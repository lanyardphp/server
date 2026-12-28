<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Keyring\Enums\Assurance;
use Lanyard\Access\ClientAccess;
use Lanyard\Access\Groups;
use Lanyard\Access\Models\Group;
use Lanyard\Admin\AdminRole;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\Clients;
use Lanyard\Models\Client;
use LogicException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Feature\Oidc\OidcTestCase;

/**
 * Admin roles in the console, an owner's alone: the list of who may take
 * which role over what, with each active one's end; granting a role to
 * someone by the address they sign in with, over everything, a group or an
 * app; revoking one; and ending someone's activation early. Each wants a
 * verification from the last five minutes and is a row in the audit log by
 * the owner. Nobody changes their own.
 */
class AdminRolesTest extends OidcTestCase
{
    private const string TABLE = 'lanyard_audit_events';

    private User $sam;

    private User $dana;

    private Group $staff;

    private Client $payroll;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-12-23 10:00:00'));
        $this->sam = $this->activeAdmin(Role::Owner, RoleScope::everything(), ['name' => 'Sam Okafor', 'email' => 'sam@example.com']);
        $this->dana = User::factory()->withSecondFactor()->create(['name' => 'Dana Reyes', 'email' => 'dana@example.com']);
        $this->staff = app(Groups::class)->create('staff', 'Staff', null);
        $this->payroll = $this->makeClient('Payroll', 'https://payroll.test');
    }

    public function test_the_list_has_every_eligibility_with_its_person_role_scope_and_end_and_what_a_grant_may_cover(): void
    {
        $roles = app(AdminRoles::class);
        $roles->grant((string) $this->dana->id, Role::AccessAdmin, RoleScope::group($this->staff->id), null);
        $roles->grant((string) $this->dana->id, Role::AppAdmin, RoleScope::client($this->payroll->id), null);
        $roles->activate((string) $this->dana->id, Role::AppAdmin, RoleScope::client($this->payroll->id), 15, 'Changing the redirect URIs');
        app(Clients::class)->retire($this->makeClient('Old wiki', 'https://old-wiki.test'));
        // An agent names itself: a grant over one is the shell's.
        Client::query()->forceCreate([
            'id' => 'https://agent.example/client.json',
            'name' => 'Payroll assistant',
            'secret' => null,
            'redirect_uris' => ['http://127.0.0.1/callback'],
            'post_logout_redirect_uris' => [],
            'grant_types' => ['authorization_code'],
            'scopes' => ['openid'],
            'access' => ClientAccess::Everyone,
            'first_party' => false,
            'metadata_document' => true,
        ]);

        $this->assertAppPage($this->console()->getJson(route('admin.roles')), 'admin.roles')->assertExactJson([
            'roles' => [
                ['id' => $this->roleId($this->dana, Role::AccessAdmin), 'personId' => (string) $this->dana->id, 'person' => 'Dana Reyes', 'email' => 'dana@example.com', 'role' => 'Access admin', 'scope' => 'Staff', 'activeUntil' => null, 'active' => false, 'canChange' => true],
                ['id' => $this->roleId($this->dana, Role::AppAdmin), 'personId' => (string) $this->dana->id, 'person' => 'Dana Reyes', 'email' => 'dana@example.com', 'role' => 'App admin', 'scope' => 'Payroll', 'activeUntil' => '2026-12-23T10:15:00+00:00', 'active' => true, 'canChange' => true],
                ['id' => $this->roleId($this->sam, Role::Owner), 'personId' => (string) $this->sam->id, 'person' => 'Sam Okafor', 'email' => 'sam@example.com', 'role' => 'Owner', 'scope' => null, 'activeUntil' => '2026-12-23T14:00:00+00:00', 'active' => true, 'canChange' => false],
            ],
            'groups' => [['name' => 'staff', 'displayName' => 'Staff']],
            'apps' => [['id' => $this->client->id, 'name' => 'App A'], ['id' => $this->payroll->id, 'name' => 'Payroll']],
            'standing' => false,
        ]);
    }

    public function test_with_standing_roles_the_list_has_every_grant_active_with_no_end(): void
    {
        $this->eligible();
        config(['lanyard.admin.standing_roles' => true]);

        // Sam's activation from before the switch still runs, but a standing role has no end.
        $this->assertAppPage($this->console()->getJson(route('admin.roles')), 'admin.roles')
            ->assertJsonPath('roles.*.activeUntil', [null, null])
            ->assertJsonPath('roles.*.active', [true, true])
            ->assertJsonPath('standing', true);
    }

    public function test_the_list_reads_the_groups_and_apps_as_often_however_many_roles_it_has(): void
    {
        $roles = app(AdminRoles::class);
        $queries = function (): int {
            DB::flushQueryLog();
            $this->console()->getJson(route('admin.roles'))->assertOk();

            return count(DB::getQueryLog());
        };
        $roles->grant((string) $this->dana->id, Role::AccessAdmin, RoleScope::group($this->staff->id), null);
        $roles->grant((string) $this->dana->id, Role::AppAdmin, RoleScope::client($this->payroll->id), null);
        DB::enableQueryLog();
        $queries();
        $few = $queries();

        foreach (['ops', 'sales', 'support'] as $name) {
            $roles->grant((string) $this->dana->id, Role::AccessAdmin, RoleScope::group(app(Groups::class)->create($name, ucfirst($name), null)->id), null);
            $roles->grant((string) $this->dana->id, Role::AppAdmin, RoleScope::client($this->makeClient(ucfirst($name), "https://{$name}.test")->id), null);
        }

        $this->assertSame($few, $queries());
    }

    public function test_granting_makes_them_eligible_over_what_was_chosen_with_one_row_each_by_the_owner(): void
    {
        $grants = [
            ['access-admin', 'group:staff', 'Dana Reyes may take Access admin for Staff.'],
            ['app-admin', "app:{$this->payroll->id}", 'Dana Reyes may take App admin for Payroll.'],
            ['owner', 'everything', 'Dana Reyes may take Owner.'],
        ];

        foreach ($grants as [$role, $scope, $message]) {
            $this->console()->postJson(route('admin.roles.store'), ['person' => 'dana@example.com', 'role' => $role, 'scope' => $scope])
                ->assertOk()
                ->assertJsonPath('message', $message);
        }

        $this->assertEquals(
            [[Role::AccessAdmin, RoleScope::group($this->staff->id)], [Role::AppAdmin, RoleScope::client($this->payroll->id)], [Role::Owner, RoleScope::everything()]],
            array_map(fn (AdminRole $role) => [$role->role, $role->scope], app(AdminRoles::class)->of((string) $this->dana->id)),
        );
        $this->assertSame([null, null, null], array_map(fn (AdminRole $role) => $role->activeUntil, app(AdminRoles::class)->of((string) $this->dana->id)));
        $granted = fn () => DB::table(self::TABLE)->where(['action' => 'admin_role_granted', 'user_id' => (string) $this->dana->id, 'actor_id' => (string) $this->sam->id])->count();
        $this->assertSame(3, $granted());
        $this->assertDatabaseHas(self::TABLE, ['action' => 'admin_role_granted', 'user_id' => (string) $this->dana->id, 'group_id' => $this->staff->id]);
        $this->assertDatabaseHas(self::TABLE, ['action' => 'admin_role_granted', 'user_id' => (string) $this->dana->id, 'client_id' => $this->payroll->id]);

        // The same role over the same again changes nothing, and says so.
        $this->console()->postJson(route('admin.roles.store'), ['person' => 'dana@example.com', 'role' => 'owner', 'scope' => 'everything'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role' => 'Dana Reyes may already take Owner.']);
        $this->assertSame(3, $granted());
    }

    public function test_with_standing_roles_a_grant_says_they_hold_the_role(): void
    {
        config(['lanyard.admin.standing_roles' => true]);
        $grant = fn () => $this->console()->postJson(route('admin.roles.store'), ['person' => 'dana@example.com', 'role' => 'access-admin', 'scope' => 'group:staff']);

        $grant()->assertOk()->assertJsonPath('message', 'Dana Reyes now holds Access admin for Staff.');
        $grant()->assertUnprocessable()->assertJsonValidationErrors(['role' => 'Dana Reyes already holds Access admin for Staff.']);
        $this->console()->deleteJson(route('admin.roles.destroy', $this->roleId($this->dana, Role::AccessAdmin)))
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes no longer holds Access admin for Staff.');
    }

    public function test_granting_is_refused_for_nobody_someone_who_cant_sign_in_or_themselves(): void
    {
        $this->dana->forceFill(['disabled_at' => now()->subDay()])->save();

        foreach (['dana@example.com', 'nobody@example.com', 'sam@example.com'] as $person) {
            $this->console()->postJson(route('admin.roles.store'), ['person' => $person, 'role' => 'access-admin', 'scope' => 'everything'])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('person');
        }

        $this->console()->postJson(route('admin.roles.store'), ['person' => 'sam@example.com', 'role' => 'access-admin', 'scope' => 'everything'])
            ->assertJsonValidationErrors(['person' => 'You can’t change your own access.']);
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_granted', 'actor_id' => (string) $this->sam->id]);
        $this->assertSame([], app(AdminRoles::class)->of((string) $this->dana->id));
    }

    public function test_granting_is_refused_for_an_owner_narrowed_an_app_admin_over_a_group_or_a_group_or_app_there_isnt(): void
    {
        $retired = $this->makeClient('Old wiki', 'https://old-wiki.test');
        app(Clients::class)->retire($retired);
        $refused = [
            ['owner', 'group:staff'],
            ['owner', "app:{$this->payroll->id}"],
            ['app-admin', 'group:staff'],
            ['access-admin', 'group:no-such-group'],
            ['access-admin', 'app:no-such-app'],
            ['access-admin', "app:{$retired->id}"],
            ['access-admin', 'somewhere'],
            ['access-admin', ''],
        ];

        foreach ($refused as [$role, $scope]) {
            $this->console()->postJson(route('admin.roles.store'), ['person' => 'dana@example.com', 'role' => $role, 'scope' => $scope])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('scope');
        }

        $this->console()->postJson(route('admin.roles.store'), ['person' => 'dana@example.com', 'role' => 'superuser', 'scope' => 'everything'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('role');
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_granted', 'actor_id' => (string) $this->sam->id]);
        $this->assertSame([], app(AdminRoles::class)->of((string) $this->dana->id));
    }

    public function test_revoking_takes_the_role_and_ends_its_activation_with_one_row_by_the_owner(): void
    {
        $this->eligible(active: true);
        $role = $this->roleId($this->dana, Role::AccessAdmin);

        $this->console()->deleteJson(route('admin.roles.destroy', $role))
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes may no longer take Access admin for Staff.');
        $this->console()->deleteJson(route('admin.roles.destroy', $role))->assertNotFound();

        $row = DB::table(self::TABLE)->where('action', 'admin_role_revoked')->sole();
        $this->assertSame([(string) $this->dana->id, (string) $this->sam->id, $this->staff->id, '2026-12-23T11:00:00Z'], [$row->user_id, $row->actor_id, (int) $row->group_id, json_decode((string) $row->details, true)['active_until']]);
        $this->assertSame([], app(AdminRoles::class)->of((string) $this->dana->id));
    }

    public function test_ending_someones_activation_early_ends_it_once_with_one_row_by_the_owner_and_keeps_the_role(): void
    {
        $this->eligible(active: true);
        $this->travel(10)->minutes();
        $role = $this->roleId($this->dana, Role::AccessAdmin);

        $this->console()->postJson(route('admin.roles.end', $role))
            ->assertOk()
            ->assertJsonPath('message', 'Access admin for Staff is no longer active for Dana Reyes.');
        $this->console()->postJson(route('admin.roles.end', $role))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role' => 'Access admin for Staff isn’t active for Dana Reyes.']);

        $row = DB::table(self::TABLE)->where('action', 'admin_role_ended')->sole();
        $this->assertSame([(string) $this->dana->id, (string) $this->sam->id, ['role' => 'access-admin', 'active_until' => '2026-12-23T11:00:00Z', 'ended' => 'early']], [$row->user_id, $row->actor_id, json_decode((string) $row->details, true)]);
        $this->assertNull(app(AdminRoles::class)->of((string) $this->dana->id)[0]->activeUntil);
    }

    public function test_nobody_revokes_or_ends_their_own_role(): void
    {
        $role = $this->roleId($this->sam, Role::Owner);

        $this->console()->deleteJson(route('admin.roles.destroy', $role))->assertForbidden();
        $this->console()->postJson(route('admin.roles.end', $role))->assertForbidden();

        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_revoked']);
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_ended']);
        $this->assertNotNull(app(AdminRoles::class)->of((string) $this->sam->id)[0]->activeUntil);
    }

    public function test_a_role_named_by_an_id_that_isnt_one_or_isnt_as_stored_is_a_404(): void
    {
        $this->eligible(active: true);

        foreach (['x', '999', '0'.$this->roleId($this->dana, Role::AccessAdmin)] as $role) {
            $this->console()->deleteJson(route('admin.roles.destroy', $role))->assertNotFound();
            $this->console()->postJson(route('admin.roles.end', $role))->assertNotFound();
        }

        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_revoked']);
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_ended']);
        $this->assertNotNull(app(AdminRoles::class)->of((string) $this->dana->id)[0]->activeUntil);
    }

    public function test_the_list_and_each_change_want_a_verification_from_the_last_five_minutes(): void
    {
        $this->eligible(active: true);
        $role = $this->roleId($this->dana, Role::AccessAdmin);
        $stale = fn () => $this->console()->freshAt(now()->subMinutes(6));

        $stale()->getJson(route('admin.roles'))->assertStatus(423);
        $stale()->postJson(route('admin.roles.store'), ['person' => 'dana@example.com', 'role' => 'owner', 'scope' => 'everything'])->assertStatus(423);
        $stale()->deleteJson(route('admin.roles.destroy', $role))->assertStatus(423);
        $stale()->postJson(route('admin.roles.end', $role))->assertStatus(423);

        $this->assertSame(['admin_role_granted', 'admin_role_activated'], DB::table(self::TABLE)->where('user_id', (string) $this->dana->id)->orderBy('id')->pluck('action')->all());
        $this->assertNotNull(app(AdminRoles::class)->of((string) $this->dana->id)[0]->activeUntil);
        $this->console()->freshAt(now()->subMinutes(4))->getJson(route('admin.roles'))->assertOk();
    }

    #[DataProvider('everyRoleButOwner')]
    public function test_nobody_but_an_owner_reads_the_list_grants_revokes_or_ends_a_role(Role $role): void
    {
        $this->eligible(active: true);
        $id = $this->roleId($this->dana, Role::AccessAdmin);
        $admin = $this->activeAdmin($role, RoleScope::everything());
        $console = fn () => $this->actingAs($admin)->withAssurance(Assurance::AAL2);

        $console()->getJson(route('admin.roles'))->assertForbidden();
        $console()->postJson(route('admin.roles.store'), ['person' => 'dana@example.com', 'role' => 'owner', 'scope' => 'everything'])->assertForbidden();
        $console()->deleteJson(route('admin.roles.destroy', $id))->assertForbidden();
        $console()->postJson(route('admin.roles.end', $id))->assertForbidden();

        $this->assertSame([Role::AccessAdmin], array_map(fn (AdminRole $role) => $role->role, app(AdminRoles::class)->of((string) $this->dana->id)));
        $this->assertNotNull(app(AdminRoles::class)->of((string) $this->dana->id)[0]->activeUntil);
    }

    /** @return array<string, array{Role}> */
    public static function everyRoleButOwner(): array
    {
        return ['an access admin over everything' => [Role::AccessAdmin], 'an app admin over everything' => [Role::AppAdmin]];
    }

    private function console(): static
    {
        return $this->actingAs($this->sam)->withAssurance(Assurance::AAL2);
    }

    /** Dana may take access admin over Staff, and has it active for an hour if asked. */
    private function eligible(bool $active = false): void
    {
        $roles = app(AdminRoles::class);
        $roles->grant((string) $this->dana->id, Role::AccessAdmin, RoleScope::group($this->staff->id), null);

        if ($active) {
            $roles->activate((string) $this->dana->id, Role::AccessAdmin, RoleScope::group($this->staff->id), 60, 'Tidying Staff');
        }
    }

    /** The ID of the person's eligibility for the role, as the page names it. */
    private function roleId(User $person, Role $role): int
    {
        return array_find(app(AdminRoles::class)->of((string) $person->id), fn (AdminRole $eligibility) => $eligibility->role === $role)?->id
            ?? throw new LogicException("They aren't eligible for {$role->value}.");
    }

    /** @param  array<string, string>  $attributes */
    private function activeAdmin(Role $role, RoleScope $scope, array $attributes = []): User
    {
        $admin = User::factory()->withSecondFactor()->create($attributes);
        $roles = app(AdminRoles::class);
        $roles->grant((string) $admin->id, $role, $scope, null);
        $roles->activate((string) $admin->id, $role, $scope, 240, 'Looking after the console');

        return $admin;
    }
}
