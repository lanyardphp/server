<?php

namespace App\Admin;

use App\Models\User;
use Illuminate\Support\Str;
use Lanyard\Access\Groups;
use Lanyard\Admin\Ability;
use Lanyard\Admin\AdminRole;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\Clients;

/**
 * What the admin console's frame shows around every page: the nav as far
 * as the admin's roles reach, their roles with when each active one ends,
 * and any owner activated from the shell (break-glass).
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
        private Groups $groups,
        private Clients $clients,
    ) {}

    /**
     * The address of a console page in the browser: its route's path, less
     * the /api the Nuxt app reads its data from.
     */
    public static function page(string $route): string
    {
        return Str::replaceStart('/api/', '/', route($route, absolute: false));
    }

    /** @return array{adminNav: list<array{title: string, items: list<array{title: string, href: string}>}>, adminRoles: list<array{role: string, scope: string|null, activeUntil: string|null}>, breakGlass: list<array{name: string, activeUntil: string|null}>} */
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

    /** @return list<array{role: string, scope: string|null, activeUntil: string|null}> the admin roles they may take, each with when it ends if it's active */
    public function roles(string $adminId): array
    {
        return array_map($this->tag(...), $this->roles->of($adminId));
    }

    /** @return array{role: string, scope: string|null, activeUntil: string|null} the role as the console names it, with when it ends if it's active */
    public function tag(AdminRole $role): array
    {
        return [
            'role' => self::label($role->role),
            'scope' => $this->scope($role->scope),
            'activeUntil' => $role->activeUntil?->format(DATE_ATOM),
        ];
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

    /** The group's or app's name, or null for everything. */
    private function scope(RoleScope $scope): ?string
    {
        $group = $scope->groupId();
        $client = $scope->clientId();

        return match (true) {
            $group !== null => $this->groups->all()->firstWhere('id', $group)->display_name ?? "Group {$group}",
            $client !== null => $this->clients->stored($client)->name ?? $client,
            default => null,
        };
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
