<?php

namespace App\Admin;

use App\Models\User;
use Illuminate\Support\Str;
use Lanyard\Access\Models\Group;
use Lanyard\Admin\Ability;
use Lanyard\Admin\AdminRole;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Models\Client;

/**
 * What the admin console's frame shows around every page: the nav as far
 * as the admin's roles reach, their roles with whether each is active and
 * when an activation ends (a standing one doesn't), and any owner activated
 * from the shell (break-glass).
 *
 * @internal
 */
final readonly class ConsoleContext
{
    /** The nav, by group: each link's title, route and the ability that shows it. */
    private const array NAV = [
        'Console' => [
            ['Overview', 'admin.home', Ability::ReadConsole],
        ],
        'Directory' => [
            ['People', 'admin.people', Ability::ReadConsole],
            ['Groups', 'admin.groups', Ability::ReadConsole],
        ],
        'Apps' => [
            ['Apps', 'admin.apps', Ability::ReadConsole],
            ['Agents', 'admin.agents', Ability::ReadConsole],
        ],
        'Access' => [
            ['Requests', 'admin.requests', Ability::ReadConsole],
            ['Reviews', 'admin.reviews', Ability::ReadConsole],
            ['Minimum levels', 'admin.minimums', Ability::ReadConsole],
            ['Lockouts', 'admin.lockouts', Ability::ReadConsole],
        ],
        'Activity' => [
            ['Activity', 'admin.activity', Ability::ReadConsole],
            ['Reports', 'admin.reports', Ability::ReadConsole],
        ],
        'Settings' => [
            ['Signing keys', 'admin.keys', Ability::ReadConsole],
            ['Admin roles', 'admin.roles', Ability::GrantRoles],
        ],
    ];

    public function __construct(
        private AdminRoles $roles,
        private ConsoleAuthorizer $authorizer,
    ) {}

    /**
     * The address of a console page in the browser: its route's path, less
     * the /api the Nuxt app reads its data from.
     */
    public static function page(string $route): string
    {
        return Str::replaceStart('/api/', '/', route($route, absolute: false));
    }

    /** @return array{adminNav: list<array{title: string, items: list<array{title: string, href: string}>}>, adminRoles: list<array{role: string, scope: string|null, activeUntil: string|null, active: bool}>, breakGlass: list<array{name: string, activeUntil: string|null}>} */
    public function of(string $adminId): array
    {
        return [
            'adminNav' => $this->nav($adminId),
            'adminRoles' => $this->roles($adminId),
            'breakGlass' => $this->breakGlass(),
        ];
    }

    /** @return list<array{title: string, items: list<array{title: string, href: string}>}> */
    public function nav(string $adminId): array
    {
        $groups = [];

        foreach (self::NAV as $title => $links) {
            $items = [];

            foreach ($links as [$label, $route, $ability]) {
                if ($this->authorizer->allows($adminId, $ability)) {
                    $items[] = ['title' => $label, 'href' => self::page($route)];
                }
            }

            if ($items !== []) {
                $groups[] = ['title' => $title, 'items' => $items];
            }
        }

        return $groups;
    }

    /** @return list<array{role: string, scope: string|null, activeUntil: string|null, active: bool}> the admin roles they may take, each with whether it's active and when an activation ends */
    public function roles(string $adminId): array
    {
        return $this->tags($this->roles->of($adminId));
    }

    /** @return array{role: string, scope: string|null, activeUntil: string|null, active: bool} the role as the console names it, with whether it's active and when an activation ends */
    public function tag(AdminRole $role): array
    {
        return $this->tags([$role])[0];
    }

    /**
     * Each role as tag() names it, with the names of the groups and apps
     * they're over read once for them all.
     *
     * @param  list<AdminRole>  $roles
     * @return list<array{role: string, scope: string|null, activeUntil: string|null, active: bool}>
     */
    public function tags(array $roles): array
    {
        $groupIds = array_filter(array_map(fn (AdminRole $role) => $role->scope->groupId(), $roles), fn (?int $id) => $id !== null);
        $clientIds = array_filter(array_map(fn (AdminRole $role) => $role->scope->clientId(), $roles), fn (?string $id) => $id !== null);
        $groups = Group::query()->whereKey($groupIds)->pluck('display_name', 'id');
        // A retired app goes by its ID.
        $apps = Client::query()->whereKey($clientIds)->where('revoked', false)->pluck('name', 'id');

        return array_map(fn (AdminRole $role) => [
            'role' => self::label($role->role),
            'scope' => match (true) {
                $role->scope->groupId() !== null => (string) ($groups[$role->scope->groupId()] ?? "Group {$role->scope->groupId()}"),
                $role->scope->clientId() !== null => (string) ($apps[$role->scope->clientId()] ?? $role->scope->clientId()),
                default => null,
            },
            // A standing role has no end, whatever activation from before the switch still runs.
            'activeUntil' => $role->standing ? null : $role->activeUntil?->format(DATE_ATOM),
            'active' => $role->isActive(),
        ], $roles);
    }

    /** @return list<array{name: string, activeUntil: string|null}> every owner activated from the shell, while it lasts */
    public function breakGlass(): array
    {
        $activations = array_filter($this->roles->all(), fn (AdminRole $role) => $role->breakGlass && $role->isActive());
        $names = User::query()->whereKey(array_map(fn (AdminRole $role) => $role->userId, $activations))->pluck('name', 'id');

        return array_values(array_map(fn (AdminRole $role) => [
            'name' => (string) ($names[$role->userId] ?? $role->userId),
            'activeUntil' => $role->activeUntil?->format(DATE_ATOM),
        ], $activations));
    }

    /** The role as the console names it: "Access admin". */
    public static function label(Role $role): string
    {
        return match ($role) {
            Role::Owner => 'Owner',
            Role::AppAdmin => 'App admin',
            Role::AccessAdmin => 'Access admin',
        };
    }
}
