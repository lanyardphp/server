<?php

namespace App\Http\Controllers\Admin;

use App\Admin\ConsoleAuthorizer;
use App\Admin\ConsoleContext;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Contracts\Config\Repository;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Lanyard\Access\Groups;
use Lanyard\Access\Models\Group;
use Lanyard\Admin\Ability;
use Lanyard\Admin\AdminRole;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\Clients;
use Lanyard\Contracts\People;
use Lanyard\Models\Client;

/**
 * Who may take which admin role over what, an owner's page alone (every
 * route here needs GrantRoles): the list says whose session is worth
 * stealing. An owner grants a role to someone by the address they sign in
 * with, over everything, a group or an app, revokes one, and ends someone's
 * activation early (just in time; with standing roles a grant is active
 * until it's revoked). Nobody changes their own, through
 * AdminRoles::allows() on the eligibility's person. Each change is in the
 * audit log by the owner.
 *
 * @internal
 */
final class AdminRolesController extends Controller
{
    public function __construct(
        private readonly AdminRoles $roles,
        private readonly ConsoleAuthorizer $authorizer,
        private readonly ConsoleContext $context,
        private readonly Groups $groups,
        private readonly Clients $clients,
        private readonly Repository $config,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $adminId = self::adminId($request);
        $roles = $this->roles->all();
        $people = User::query()->whereKey(array_map(fn (AdminRole $role) => $role->userId, $roles))->get()->keyBy('id');
        $tags = $this->context->tags($roles);

        return response()->json([
            'roles' => collect($roles)->map(fn (AdminRole $role, int $i) => [
                'id' => $role->id,
                'personId' => $role->userId,
                'person' => $people->get($role->userId)->name ?? $role->userId,
                'email' => $people->get($role->userId)?->email,
                ...$tags[$i],
                // The list is an owner's alone, who may change anyone's but their own.
                'canChange' => $role->userId !== $adminId,
            ])->sortBy('person', SORT_STRING | SORT_FLAG_CASE)->values()->all(),
            'groups' => array_values($this->groups->all()->sortBy('display_name', SORT_STRING | SORT_FLAG_CASE)
                ->map(fn (Group $group) => ['name' => $group->name, 'displayName' => $group->display_name])->all()),
            // Agents name themselves, so a grant over one is the shell's (lanyard:admin grant --client).
            'apps' => array_values($this->clients->all()->reject(fn (Client $client) => $client->revoked || $client->metadata_document)
                ->map(fn (Client $client) => ['id' => $client->id, 'name' => $client->name])->all()),
            'standing' => $this->standing(),
        ]);
    }

    /**
     * The person, by the address they sign in with, may take the role (with
     * standing roles, holds it) over everything ("everything"), a group by
     * its name ("group:staff") or an app by its ID ("app:<id>"): one there
     * is, and an app not retired.
     */
    public function store(Request $request, People $people): JsonResponse
    {
        $adminId = self::adminId($request);
        $given = $request->validate([
            'person' => ['required', 'string'],
            'role' => ['required', Rule::enum(Role::class)],
            'scope' => ['required', 'string'],
        ]);
        $person = $people->findByLogin($given['person'])
            ?? throw ValidationException::withMessages(['person' => "Nobody signs in as {$given['person']}."]);
        $personId = (string) $person->getAuthIdentifier();
        $role = Role::from($given['role']);
        [$scope, $over] = $this->scope($given['scope']);
        $this->authorizer->authorizeOnPerson($adminId, Ability::GrantRoles, $scope, $personId, 'person');
        $name = $person instanceof User ? $person->name : $given['person'];
        $label = self::label(ConsoleContext::label($role), $over);

        if (! $this->roles->grant($personId, $role, $scope, $adminId)) {
            throw ValidationException::withMessages(['role' => $this->standing() ? "{$name} already holds {$label}." : "{$name} may already take {$label}."]);
        }

        return response()->json(['message' => $this->standing() ? "{$name} now holds {$label}." : "{$name} may take {$label}."]);
    }

    /** They may no longer take (or hold) the role, and an activation of it ends with it. */
    public function destroy(Request $request, string $role): JsonResponse
    {
        [$role, $name, $label] = $this->changing($request, $role);

        abort_unless($this->roles->revoke($role->userId, $role->role, $role->scope, self::adminId($request)), 404);

        return response()->json(['message' => $this->standing() ? "{$name} no longer holds {$label}." : "{$name} may no longer take {$label}."]);
    }

    /** @throws ValidationException under role when it isn't active */
    public function end(Request $request, string $role): JsonResponse
    {
        [$role, $name, $label] = $this->changing($request, $role);

        if (! $this->roles->end($role->userId, $role->role, $role->scope, self::adminId($request))) {
            throw ValidationException::withMessages(['role' => "{$label} isn’t active for {$name}."]);
        }

        return response()->json(['message' => "{$label} is no longer active for {$name}."]);
    }

    /**
     * The eligibility by its ID as stored ("012" isn't 12), or a 404, with
     * its person's name and its own, once the admin may change it: never
     * their own, since the route names no person for the console's guard.
     *
     * @return array{AdminRole, string, string}
     */
    private function changing(Request $request, string $id): array
    {
        $role = array_find($this->roles->all(), fn (AdminRole $role) => (string) $role->id === $id) ?? abort(404);
        $this->authorizer->authorize(self::adminId($request), Ability::GrantRoles, onPerson: $role->userId);
        $tag = $this->context->tag($role);

        return [$role, User::query()->find($role->userId)->name ?? $role->userId, self::label($tag['role'], $tag['scope'])];
    }

    /**
     * @return array{RoleScope, string|null} the scope the form names, with the group's or app's name
     *
     * @throws ValidationException under scope for a group or app there isn't, or a retired app
     */
    private function scope(string $given): array
    {
        if ($given === 'everything') {
            return [RoleScope::everything(), null];
        }

        [$type, $id] = explode(':', $given, 2) + [1 => ''];

        if ($type === 'group') {
            $group = $this->groups->named($id, 'scope');

            return [RoleScope::group($group->id), $group->display_name];
        }

        if ($type === 'app') {
            $client = $this->clients->stored($id) ?? throw ValidationException::withMessages(['scope' => "There is no app \"{$id}\", or it’s retired."]);

            return [RoleScope::client($client->id), $client->name];
        }

        throw ValidationException::withMessages(['scope' => 'Choose everything, a group or an app.']);
    }

    /** Whether a grant is the role itself (lanyard.admin.standing_roles), not one to take for a while. */
    private function standing(): bool
    {
        return (bool) $this->config->get('lanyard.admin.standing_roles');
    }

    /** "Access admin for Staff", or the role alone over everything. */
    private static function label(string $role, ?string $over): string
    {
        return $over === null ? $role : "{$role} for {$over}";
    }

    private static function adminId(Request $request): string
    {
        return (string) $request->user()->getAuthIdentifier();
    }
}
