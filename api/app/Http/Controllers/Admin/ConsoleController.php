<?php

namespace App\Http\Controllers\Admin;

use App\Admin\ConsoleContext;
use App\Http\Controllers\Controller;
use Illuminate\Contracts\Config\Repository;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Lanyard\Admin\AdminRole;
use Lanyard\Admin\AdminRoles;

/**
 * The console's frame (the nav, the admin's roles, any break-glass owner),
 * which the Nuxt app's admin layout asks for beside each page's own data;
 * Overview, which shows the frame's roles, so it answers only whether
 * they're standing; and the page someone eligible with no role active is
 * sent to, where they take one of their roles for a while with a reason,
 * or end one early. Each acts only on the admin's own roles, named by their
 * IDs. That page is just in time only: with standing roles
 * (lanyard.admin.standing_roles) there is nothing to take or end, so its
 * routes answer 404, the page and taking a role after the verification from
 * the last 5 minutes they ask for first.
 *
 * @internal
 */
final class ConsoleController extends Controller
{
    /** The activations the page offers, in minutes, up to the longest allowed, which it offers too. */
    private const array DURATIONS = [15, 60, 240];

    /** The one chosen at first, when it's offered; else the longest. */
    private const int PRESELECTED = 60;

    public function __construct(
        private readonly ConsoleContext $context,
        private readonly AdminRoles $roles,
        private readonly Repository $config,
    ) {}

    public function context(Request $request): JsonResponse
    {
        return response()->json($this->context->of(self::adminId($request)));
    }

    public function home(): JsonResponse
    {
        return response()->json(['standing' => (bool) $this->config->get('lanyard.admin.standing_roles')]);
    }

    public function activate(Request $request): JsonResponse
    {
        $this->onlyJustInTime();
        $durations = $this->durations();

        return response()->json([
            'roles' => $this->choices($this->roles->of(self::adminId($request))),
            'durations' => $durations,
            'preselected' => in_array(self::PRESELECTED, $durations, true) ? self::PRESELECTED : max($durations),
        ]);
    }

    /** One of their roles for one of the durations offered, with a reason; one active already gets the new end. */
    public function storeActivation(Request $request): JsonResponse
    {
        $this->onlyJustInTime();
        $adminId = self::adminId($request);
        $given = $request->validate([
            'role' => ['required'],
            'minutes' => ['required', 'integer', Rule::in($this->durations())],
            'reason' => ['required', 'string', 'max:'.AdminRoles::REASON_MAX_LENGTH],
        ]);
        $role = $this->own($adminId, $given['role']);

        $this->roles->activate($adminId, $role->role, $role->scope, (int) $given['minutes'], (string) $given['reason']);

        return response()->json(['message' => "{$this->choice($role)['label']} is active."]);
    }

    /** @throws ValidationException under role when it isn't active */
    public function endActivation(Request $request, string $role): JsonResponse
    {
        $this->onlyJustInTime();
        $adminId = self::adminId($request);
        $own = $this->own($adminId, $role);
        $label = $this->choice($own)['label'];

        if (! $this->roles->end($adminId, $own->role, $own->scope, $adminId)) {
            throw ValidationException::withMessages(['role' => "{$label} isn’t active."]);
        }

        return response()->json(['message' => "{$label} is no longer active."]);
    }

    private function onlyJustInTime(): void
    {
        abort_if((bool) $this->config->get('lanyard.admin.standing_roles'), 404);
    }

    /** @return non-empty-list<int> */
    private function durations(): array
    {
        $longest = (int) $this->config->get('lanyard.admin.max_activation');
        $offered = array_values(array_filter(self::DURATIONS, fn (int $minutes) => $minutes <= $longest));

        return in_array($longest, $offered, true) ? $offered : [...$offered, $longest];
    }

    /** @return array{id: int, role: string, label: string, scope: string|null, activeUntil: string|null, active: bool} */
    private function choice(AdminRole $role): array
    {
        return $this->choices([$role])[0];
    }

    /**
     * @param  list<AdminRole>  $roles
     * @return list<array{id: int, role: string, label: string, scope: string|null, activeUntil: string|null, active: bool}>
     */
    private function choices(array $roles): array
    {
        return array_map(fn (AdminRole $role, array $tag) => [
            'id' => $role->id,
            'role' => $tag['role'],
            'label' => $tag['scope'] === null ? $tag['role'] : "{$tag['role']} for {$tag['scope']}",
            'scope' => $tag['scope'],
            'activeUntil' => $tag['activeUntil'],
            'active' => $tag['active'],
        ], $roles, $this->context->tags($roles));
    }

    /** The admin's own role by its ID as stored ("012" isn't 12), or a 404. */
    private function own(string $adminId, mixed $id): AdminRole
    {
        $id = is_int($id) ? (string) $id : $id;

        return array_find($this->roles->of($adminId), fn (AdminRole $role) => (string) $role->id === $id) ?? abort(404);
    }

    private static function adminId(Request $request): string
    {
        return (string) $request->user()->getAuthIdentifier();
    }
}
