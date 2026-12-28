<?php

namespace Tests\Feature\Admin;

use App\Admin\ConsoleAuthorizer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route as Routes;
use Keyring\Enums\Assurance;
use Lanyard\Access\Groups;
use Lanyard\Admin\Ability;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/**
 * The console's guard: every /admin route wants a second factor, a recent
 * verification and an admin role active now. Someone eligible with no role
 * active is sent to activate one; anyone else gets a 403. Each route that
 * changes something names the ability it needs, checked over the group or
 * app it acts on. The tests walk the route list, so a new route can't skip
 * any of it. The Nuxt app's pages read their data under /api/admin, where
 * the walk finds those routes too. With standing roles a grant is active,
 * so nobody is sent to activate, and every other check stays.
 */
class ConsoleGuardTest extends TestCase
{
    use RefreshDatabase;

    /** The routes someone eligible may use with no role active. */
    private const array EXEMPT = ['admin.activate', 'admin.context', 'admin.activate.store', 'admin.activate.end'];

    public function test_the_walk_finds_the_console(): void
    {
        $this->assertContains('admin.home', array_column($this->consoleRoutes(), 'name'));
        $this->assertContains('admin.activate', array_column($this->consoleRoutes(), 'name'));
    }

    #[TestWith([false])]
    #[TestWith([true])]
    public function test_every_console_route_asks_for_a_second_factor(bool $standing): void
    {
        config(['lanyard.admin.standing_roles' => $standing]);
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());

        foreach ($this->consoleRoutes() as $route) {
            $this->actingAs($owner)->withAssurance(Assurance::AAL1)
                ->call($route['method'], $route['uri'])
                ->assertRedirect(route('keyring.confirm.challenge'));
        }
    }

    #[TestWith([false])]
    #[TestWith([true])]
    public function test_every_console_route_asks_for_a_recent_verification(bool $standing): void
    {
        config(['lanyard.admin.standing_roles' => $standing]);
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());

        foreach ($this->consoleRoutes() as $route) {
            $this->actingAs($owner)->withAssurance(Assurance::AAL2)->freshAt(now()->subMinutes(16))
                ->call($route['method'], $route['uri'])
                ->assertRedirect(route('keyring.confirm.challenge'));
        }
    }

    #[TestWith([false])]
    #[TestWith([true])]
    public function test_every_console_route_refuses_someone_never_made_an_admin(bool $standing): void
    {
        config(['lanyard.admin.standing_roles' => $standing]);
        $person = User::factory()->withSecondFactor()->create();

        foreach ($this->consoleRoutes() as $route) {
            $this->actingAs($person)->withAssurance(Assurance::AAL2)
                ->call($route['method'], $route['uri'])
                ->assertForbidden();
        }
    }

    public function test_someone_eligible_with_no_role_active_is_sent_to_activate_one(): void
    {
        $person = User::factory()->withSecondFactor()->create();
        app(AdminRoles::class)->grant((string) $person->id, Role::AccessAdmin, RoleScope::everything(), null);

        foreach ($this->consoleRoutes() as $route) {
            $response = $this->actingAs($person)->withAssurance(Assurance::AAL2)->call($route['method'], $route['uri']);

            if (in_array($route['name'], self::EXEMPT, true)) {
                $this->assertNotContains($response->getStatusCode(), [302, 303, 403], "{$route['name']} is open to them");
            } else {
                $response->assertRedirect('/admin/activate');
            }
        }
    }

    /**
     * The Nuxt app asks in JSON and is told why, and where to go: a form's
     * refusal is followed only as one of Keyring's redirects. A page load of
     * the same address is sent to the activation page.
     */
    public function test_the_app_is_told_someone_eligible_with_no_role_active_must_activate_one(): void
    {
        $person = User::factory()->withSecondFactor()->create();
        app(AdminRoles::class)->grant((string) $person->id, Role::AccessAdmin, RoleScope::everything(), null);

        foreach ($this->consoleRoutes() as $route) {
            if (in_array($route['name'], self::EXEMPT, true)) {
                continue;
            }

            $this->actingAs($person)->withAssurance(Assurance::AAL2)
                ->json($route['method'], $route['uri'])
                ->assertForbidden()
                ->assertJsonPath('reason', 'activate')
                ->assertJsonPath('redirect', '/admin/activate');
        }

        $this->actingAs($person)->withAssurance(Assurance::AAL2)
            ->get(route('admin.people'))
            ->assertFound()
            ->assertRedirect('/admin/activate');
    }

    public function test_the_activation_page_shows_what_they_may_activate(): void
    {
        $person = User::factory()->withSecondFactor()->create();
        app(AdminRoles::class)->grant((string) $person->id, Role::AccessAdmin, RoleScope::everything(), null);

        $this->assertAppPage($this->actingAs($person)->withAssurance(Assurance::AAL2)->getJson(route('admin.activate')), 'admin.activate')
            ->assertExactJson([
                'roles' => [['id' => app(AdminRoles::class)->of((string) $person->id)[0]->id, 'role' => 'Access admin', 'label' => 'Access admin', 'scope' => null, 'activeUntil' => null, 'active' => false]],
                'durations' => [15, 60, 240],
                'preselected' => 60,
            ]);
        $this->assertAppPage($this->actingAs($person)->withAssurance(Assurance::AAL2)->getJson(route('admin.context')), 'admin.context')
            ->assertJsonPath('adminRoles', [['role' => 'Access admin', 'scope' => null, 'activeUntil' => null, 'active' => false]])
            ->assertJsonPath('adminNav', []);
    }

    public function test_with_standing_roles_a_grant_opens_the_console_with_nothing_to_activate(): void
    {
        config(['lanyard.admin.standing_roles' => true]);
        $admin = User::factory()->withSecondFactor()->create();
        $roles = app(AdminRoles::class);
        $roles->grant((string) $admin->id, Role::AccessAdmin, RoleScope::everything(), null);
        $as = fn () => $this->actingAs($admin)->withAssurance(Assurance::AAL2);

        foreach ($this->consoleRoutes() as $route) {
            if (! in_array($route['name'], self::EXEMPT, true)) {
                $this->assertNotSame('activate', $as()->json($route['method'], $route['uri'])->json('reason'), "{$route['name']} sends them to activate");
            }
        }

        $as()->getJson(route('admin.home'))->assertOk()->assertExactJson(['standing' => true]);
        $as()->getJson(route('admin.context'))->assertJsonPath('adminRoles', [['role' => 'Access admin', 'scope' => null, 'activeUntil' => null, 'active' => true]]);
        // Nothing to take or end: the activation page's routes are just in time only.
        $as()->getJson(route('admin.activate'))->assertNotFound();
        $as()->postJson(route('admin.activate.store'), ['role' => $roles->of((string) $admin->id)[0]->id, 'minutes' => 60, 'reason' => 'Tidying the groups'])->assertNotFound();
        $as()->deleteJson(route('admin.activate.end', $roles->of((string) $admin->id)[0]->id))->assertNotFound();
        // What they change is theirs in the audit log, as just in time.
        $as()->postJson(route('admin.groups.store'), ['name' => 'finance', 'display_name' => 'Finance'])->assertCreated();
        $this->assertSame((string) $admin->id, DB::table('lanyard_audit_events')->where('action', 'group_created')->sole()->actor_id);
        $this->assertDatabaseMissing('lanyard_audit_events', ['action' => 'admin_role_activated']);

        $roles->revoke((string) $admin->id, Role::AccessAdmin, RoleScope::everything(), null);

        $as()->getJson(route('admin.home'))->assertForbidden();
    }

    /**
     * With standing roles a grant is power, so the checks for a verification
     * from the last 5 minutes are what stands before anyone gains a role or
     * does what's hardest to undo. Each still asks, and the list is exactly
     * these.
     */
    public function test_with_standing_roles_the_five_minute_checks_stay(): void
    {
        config(['lanyard.admin.standing_roles' => true]);
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        $someone = User::factory()->create();
        $checked = [];

        foreach ($this->consoleRoutes(['person' => (string) $someone->id]) as $route) {
            if (! in_array('keyring.fresh:5m', Routes::getRoutes()->getByName($route['name'])->gatherMiddleware(), true)) {
                continue;
            }

            $this->actingAs($owner)->withAssurance(Assurance::AAL2)->freshAt(now()->subMinutes(6))
                ->call($route['method'], $route['uri'])
                ->assertRedirect(route('keyring.confirm.challenge'));
            $checked[] = $route['name'];
        }

        $this->assertSame([
            'admin.activate', 'admin.activate.store',
            'admin.people.offboard', 'admin.people.enable', 'admin.people.factors.reset',
            'admin.keys.revoke', 'admin.activity.export',
            'admin.roles', 'admin.roles.store', 'admin.roles.destroy', 'admin.roles.end',
        ], $checked);
    }

    /**
     * Standing roles make every grant power, so only true turns them on: a
     * value meant as off, or any other, leaves roles just in time.
     */
    #[TestWith(['true', true])]
    #[TestWith(['(true)', true])]
    #[TestWith(['false', false])]
    #[TestWith(['off', false])]
    #[TestWith(['no', false])]
    #[TestWith(['0', false])]
    #[TestWith(['1', false])]
    #[TestWith(['', false])]
    public function test_only_true_turns_standing_roles_on(string $env, bool $standing): void
    {
        $saved = $_SERVER;
        $_SERVER['LANYARD_ADMIN_STANDING_ROLES'] = $env;

        try {
            $this->assertSame($standing, (require config_path('lanyard.php'))['admin']['standing_roles']);
        } finally {
            $_SERVER = $saved;
        }
    }

    public function test_a_role_whose_time_is_up_sends_its_admin_to_activate_again(): void
    {
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything(), minutes: 15);

        $this->actingAs($owner)->withAssurance(Assurance::AAL2)->get(route('admin.home'))->assertOk();

        $this->travel(15)->minutes();

        $this->actingAs($owner)->withAssurance(Assurance::AAL2)
            ->get(route('admin.home'))
            ->assertRedirect('/admin/activate');
        $this->assertDatabaseCount('lanyard_audit_events', 3);
        $this->assertDatabaseHas('lanyard_audit_events', ['action' => 'admin_role_ended', 'user_id' => (string) $owner->id, 'actor_id' => null]);
    }

    public function test_the_console_shows_each_active_role_and_any_break_glass_owner(): void
    {
        $this->freezeSecond();
        $sam = User::factory()->withSecondFactor()->create(['name' => 'Sam Okafor']);
        app(AdminRoles::class)->grant((string) $sam->id, Role::Owner, RoleScope::everything(), null);
        app(AdminRoles::class)->breakGlass((string) $sam->id, 'Nobody else can sign in');
        $staff = app(Groups::class)->create('staff', 'Staff', null);
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($staff->id), minutes: 60);

        $this->assertAppPage($this->actingAs($admin)->withAssurance(Assurance::AAL2)->getJson(route('admin.home')), 'admin.home')
            ->assertExactJson(['standing' => false]);
        $this->assertAppPage($this->actingAs($admin)->withAssurance(Assurance::AAL2)->getJson(route('admin.context')), 'admin.context')
            ->assertJsonPath('adminRoles', [['role' => 'Access admin', 'scope' => 'Staff', 'activeUntil' => now()->addHour()->utc()->format(DATE_ATOM), 'active' => true]])
            ->assertJsonPath('breakGlass', [['name' => 'Sam Okafor', 'activeUntil' => now()->addHour()->utc()->format(DATE_ATOM)]])
            ->assertJsonPath('adminNav', [
                ['title' => 'Console', 'items' => [['title' => 'Overview', 'href' => '/admin']]],
                ['title' => 'Directory', 'items' => [['title' => 'People', 'href' => '/admin/people'], ['title' => 'Groups', 'href' => '/admin/groups']]],
                ['title' => 'Apps', 'items' => [['title' => 'Apps', 'href' => '/admin/apps'], ['title' => 'Agents', 'href' => '/admin/agents']]],
                ['title' => 'Access', 'items' => [['title' => 'Requests', 'href' => '/admin/requests'], ['title' => 'Reviews', 'href' => '/admin/reviews'], ['title' => 'Minimum levels', 'href' => '/admin/minimum-levels'], ['title' => 'Lockouts', 'href' => '/admin/lockouts']]],
                ['title' => 'Activity', 'items' => [['title' => 'Activity', 'href' => '/admin/activity'], ['title' => 'Reports', 'href' => '/admin/reports']]],
                ['title' => 'Settings', 'items' => [['title' => 'Signing keys', 'href' => '/admin/keys']]],
            ]);
    }

    public function test_an_owner_sees_every_page_admin_roles_too(): void
    {
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());

        $this->actingAs($owner)->withAssurance(Assurance::AAL2)->getJson(route('admin.context'))
            ->assertJsonPath('adminNav', [
                ['title' => 'Console', 'items' => [['title' => 'Overview', 'href' => '/admin']]],
                ['title' => 'Directory', 'items' => [['title' => 'People', 'href' => '/admin/people'], ['title' => 'Groups', 'href' => '/admin/groups']]],
                ['title' => 'Apps', 'items' => [['title' => 'Apps', 'href' => '/admin/apps'], ['title' => 'Agents', 'href' => '/admin/agents']]],
                ['title' => 'Access', 'items' => [['title' => 'Requests', 'href' => '/admin/requests'], ['title' => 'Reviews', 'href' => '/admin/reviews'], ['title' => 'Minimum levels', 'href' => '/admin/minimum-levels'], ['title' => 'Lockouts', 'href' => '/admin/lockouts']]],
                ['title' => 'Activity', 'items' => [['title' => 'Activity', 'href' => '/admin/activity'], ['title' => 'Reports', 'href' => '/admin/reports']]],
                ['title' => 'Settings', 'items' => [['title' => 'Signing keys', 'href' => '/admin/keys'], ['title' => 'Admin roles', 'href' => '/admin/roles']]],
            ]);
    }

    public function test_every_route_that_changes_something_is_in_the_ability_map(): void
    {
        $names = array_column($this->consoleRoutes(), 'name');
        $changing = array_column(array_filter(
            $this->consoleRoutes(),
            fn (array $route) => ! in_array($route['method'], ['GET', 'HEAD', 'OPTIONS'], true) && ! in_array($route['name'], self::EXEMPT, true),
        ), 'name');

        $this->assertSame([], array_values(array_diff($changing, array_keys(ConsoleAuthorizer::routes()))), 'Each needs an ability in ConsoleAuthorizer::routes()');
        $this->assertSame([], array_values(array_diff(array_keys(ConsoleAuthorizer::routes()), $names)), 'Each is a console route');
    }

    public function test_every_mapped_route_refuses_an_admin_over_another_group_or_app(): void
    {
        $someone = User::factory()->create();
        $checked = [];

        foreach ($this->consoleRoutes(['client' => 'the-app', 'group' => '1', 'person' => (string) $someone->id]) as $route) {
            $ability = ConsoleAuthorizer::routes()[$route['name']] ?? null;

            if ($ability === null) {
                continue;
            }

            $role = $ability->heldBy(Role::AppAdmin, RoleScope::everything()) ? Role::AppAdmin : Role::AccessAdmin;
            $elsewhere = $role === Role::AccessAdmin && in_array('group', $route['parameters'], true) ? RoleScope::group(2) : RoleScope::client('another-app');
            // A new admin each time: the last one's session would sign the next one out.
            $this->flushSession();

            $this->actingAs($this->activeAdmin($role, $elsewhere))->withAssurance(Assurance::AAL2)
                ->call($route['method'], $route['uri'])
                ->assertForbidden();
            $checked[] = $route['name'];
        }

        $this->assertCount(count(ConsoleAuthorizer::routes()), $checked);
    }

    public function test_a_route_acts_on_the_group_or_app_it_names(): void
    {
        $over = fn (string $uri, string $path) => ConsoleAuthorizer::over((new Route('POST', $uri, fn () => null))->bind(Request::create($path, 'POST')));

        $this->assertEquals(RoleScope::group(7), $over('admin/groups/{group}/members', '/admin/groups/7/members'));
        $this->assertEquals(RoleScope::client('app-a'), $over('admin/apps/{client}/settings', '/admin/apps/app-a/settings'));
        $this->assertNull($over('admin/apps', '/admin/apps'));
        // An app's assignment of a group is the app's access.
        $this->assertEquals(RoleScope::client('app-a'), $over('admin/apps/{client}/groups/{group}', '/admin/apps/app-a/groups/7'));
    }

    private function activeAdmin(Role $role, RoleScope $scope, int $minutes = 60): User
    {
        $admin = User::factory()->withSecondFactor()->create();
        $roles = app(AdminRoles::class);
        $roles->grant((string) $admin->id, $role, $scope, null);

        // A standing role is active once granted, with nothing to activate.
        if (! config('lanyard.admin.standing_roles')) {
            $roles->activate((string) $admin->id, $role, $scope, $minutes, 'Looking after the console');
        }

        return $admin;
    }

    /**
     * @param  array<string, string>  $parameters  the values for the routes' parameters
     * @return list<array{name: string, method: string, uri: string, parameters: list<string>}>
     */
    private function consoleRoutes(array $parameters = []): array
    {
        $routes = array_filter(Routes::getRoutes()->getRoutes(), fn (Route $route) => preg_match('#^(api/)?admin(/|$)#', $route->uri()) === 1);

        return array_values(array_map(fn (Route $route) => [
            'name' => (string) $route->getName(),
            'method' => $route->methods()[0],
            'uri' => '/'.preg_replace_callback('/\{(\w+)\??\}/', fn (array $match) => $parameters[$match[1]] ?? 'x', $route->uri()),
            'parameters' => $route->parameterNames(),
        ], $routes));
    }
}
