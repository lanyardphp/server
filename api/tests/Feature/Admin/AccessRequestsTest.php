<?php

namespace Tests\Feature\Admin;

use App\Admin\ConsoleAuthorizer;
use App\Models\User;
use Carbon\CarbonImmutable;
use Keyring\Enums\Assurance;
use Lanyard\Access\AccessRequests;
use Lanyard\Access\Assignments;
use Lanyard\Access\ClientAccess;
use Lanyard\Access\Groups;
use Lanyard\Access\Members;
use Lanyard\Access\Models\AccessRequest;
use Lanyard\Access\Models\ClientAssignment;
use Lanyard\Access\Models\GroupMember;
use Lanyard\Access\RequestState;
use Lanyard\Admin\Ability;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\Clients;
use Lanyard\Models\Client;
use Tests\Feature\Oidc\OidcTestCase;

/**
 * The console's access requests: a chip per state, a card per request, and
 * the access ending soon with Extend. Each decision and extension names the
 * admin in the audit log and is checked against their role over the app or
 * group, and on the person.
 */
class AccessRequestsTest extends OidcTestCase
{
    private User $owner;

    private Client $payroll;

    private User $dana;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-11-27 10:00:00'));
        $this->owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        $this->payroll = $this->makeClient('Payroll', 'https://payroll.test', access: ClientAccess::Assigned);
        app(AccessRequests::class)->setRequestable($this->payroll, true, null);
        app(Clients::class)->setMinimumAcr($this->payroll, 'aal2', null);
        $this->dana = User::factory()->create(['name' => 'Dana Reyes', 'email' => 'dana@example.test']);
    }

    public function test_each_chip_lists_its_requests_newest_first_with_what_a_decision_needs(): void
    {
        $requests = app(AccessRequests::class);
        app(Groups::class)->create('finance', 'Finance', null);
        app(Members::class)->add('finance', $this->user->email, null, null);
        $declined = $requests->request((string) $this->dana->id, $this->payroll->id, null);
        $requests->deny($declined->id, (string) $this->owner->id, null);
        $ended = $requests->request((string) $this->dana->id, $this->payroll->id, 'Month end');
        $requests->approve($ended->id, (string) $this->owner->id, '+1 hour');
        $this->travel(2)->hours();
        $approved = $this->ask($this->dana, 'Covering the December run');
        $requests->approve($approved->id, (string) $this->owner->id, '2026-12-31T12:00:00Z');
        $this->travel(5)->minutes();
        $waiting = $this->ask($this->user, 'Two weeks should do it');

        $this->assertAppPage($this->console()->getJson(route('admin.requests')), 'admin.requests')
            ->assertJsonPath('state', 'waiting')
            ->assertJsonPath('counts', ['waiting' => 1, 'approved' => 1, 'declined' => 1, 'ended' => 1])
            ->assertJsonPath('requests', [[
                'id' => $waiting->id,
                'appId' => $this->payroll->id,
                'app' => 'Payroll',
                'person' => 'Alice Example',
                'email' => 'alice@example.test',
                'groups' => ['Finance'],
                'reason' => 'Two weeks should do it',
                'at' => '2026-11-27T12:05:00+00:00',
                'level' => 'aal2',
                'factors' => ['totp'],
                'decidedBy' => null,
                'decidedAt' => null,
                'until' => null,
                'canDecide' => true,
            ]]);

        $this->assertAppPage($this->console()->getJson(route('admin.requests', ['state' => 'approved'])), 'admin.requests')
            ->assertJsonPath('state', 'approved')
            ->assertJsonPath('requests.0.id', $approved->id)
            ->assertJsonPath('requests.0.decidedBy', $this->owner->name)
            ->assertJsonPath('requests.0.decidedAt', '2026-11-27T12:00:00+00:00')
            ->assertJsonPath('requests.0.until', '2026-12-31T12:00:00+00:00')
            ->assertJsonPath('requests.0.factors', [])
            ->assertJsonPath('requests.0.canDecide', false)
            ->assertJsonCount(1, 'requests');
        $this->assertAppPage($this->console()->getJson(route('admin.requests', ['state' => 'ended'])), 'admin.requests')
            ->assertJsonPath('requests.0.id', $ended->id)->assertJsonPath('requests.0.reason', 'Month end')->assertJsonCount(1, 'requests');
        $this->assertAppPage($this->console()->getJson(route('admin.requests', ['state' => 'declined'])), 'admin.requests')
            ->assertJsonPath('requests.0.id', $declined->id)->assertJsonCount(1, 'requests');
    }

    public function test_a_retired_apps_requests_wait_for_nobody(): void
    {
        $this->ask($this->dana);
        app(Clients::class)->retire($this->payroll, null);

        $this->assertAppPage($this->console()->getJson(route('admin.requests')), 'admin.requests')
            ->assertJsonPath('counts.waiting', 0)->assertJsonPath('requests', []);
        $this->assertAppPage($this->console()->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('waiting', []);
    }

    public function test_an_access_admin_over_the_app_approves_until_a_moment_as_themselves(): void
    {
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::client($this->payroll->id));
        $request = $this->ask($this->dana);

        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->postJson(route('admin.requests.approve', ['client' => $this->payroll->id, 'accessRequest' => $request->id]), ['until' => '2026-12-10T22:59:59.000Z'])
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes may use Payroll.');

        $this->assertSame(RequestState::Approved, $request->fresh()->state);
        $this->assertEquals(CarbonImmutable::parse('2026-12-10 22:59:59'), ClientAssignment::query()->where('user_id', (string) $this->dana->id)->sole()->expires_at);
        $this->assertDatabaseHas('lanyard_audit_events', ['action' => 'request_approved', 'user_id' => (string) $this->dana->id, 'actor_id' => (string) $admin->id]);
    }

    public function test_declining_is_audited_and_the_person_may_ask_again(): void
    {
        $request = $this->ask($this->dana);

        $this->console()->postJson(route('admin.requests.decline', ['client' => $this->payroll->id, 'accessRequest' => $request->id]))
            ->assertJsonPath('message', 'Declined. Dana Reyes may ask again.');

        $this->assertSame(RequestState::Denied, $request->fresh()->state);
        $this->assertDatabaseHas('lanyard_audit_events', ['action' => 'request_denied', 'actor_id' => (string) $this->owner->id]);
        $this->assertNotSame($request->id, $this->ask($this->dana)->id);
    }

    public function test_an_access_admin_over_another_app_may_neither_decide_nor_see_the_buttons(): void
    {
        $wiki = $this->makeClient('Wiki', 'https://wiki.test');
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::client($wiki->id));
        $request = $this->ask($this->dana);

        $this->assertAppPage($this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->getJson(route('admin.requests')), 'admin.requests')
            ->assertJsonPath('requests.0.canDecide', false);
        foreach (['admin.requests.approve', 'admin.requests.decline'] as $route) {
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)
                ->postJson(route($route, ['client' => $this->payroll->id, 'accessRequest' => $request->id]))
                ->assertForbidden();
            // Named under the app the admin holds, the request isn't there.
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)
                ->postJson(route($route, ['client' => $wiki->id, 'accessRequest' => $request->id]))
                ->assertNotFound();
        }

        $this->assertSame(RequestState::Pending, $request->fresh()->state);
        $this->assertDatabaseMissing('lanyard_audit_events', ['action' => 'request_approved']);
    }

    public function test_nobody_decides_their_own_request_and_only_an_owner_decides_an_admins(): void
    {
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());
        $own = $this->ask($admin);
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->postJson(route('admin.requests.approve', ['client' => $this->payroll->id, 'accessRequest' => $own->id]))
            ->assertForbidden();

        $other = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());
        // A new admin each time: the last one's session would sign the next one out.
        $this->flushSession();
        $this->actingAs($other)->withAssurance(Assurance::AAL2)
            ->postJson(route('admin.requests.approve', ['client' => $this->payroll->id, 'accessRequest' => $own->id]))
            ->assertForbidden();
        $this->assertSame(RequestState::Pending, $own->fresh()->state);

        $this->flushSession();
        $this->console()->postJson(route('admin.requests.approve', ['client' => $this->payroll->id, 'accessRequest' => $own->id]))->assertOk();
        $this->assertSame(RequestState::Approved, $own->fresh()->state);
    }

    public function test_access_ending_soon_lists_own_assignments_and_memberships_with_who_gave_them_and_why(): void
    {
        $staff = app(Groups::class)->create('staff', 'Staff', null);
        $wiki = $this->makeClient('Wiki', 'https://wiki.test', access: ClientAccess::Assigned);
        app(Assignments::class)->assignGroup($wiki, 'staff', null, null);
        app(Members::class)->add('staff', $this->user->email, '+3 days', null);
        $request = $this->ask($this->dana, 'Year-end close');
        app(AccessRequests::class)->approve($request->id, (string) $this->owner->id, '+10 days');
        app(Assignments::class)->assignPerson($wiki, $this->dana->email, '+40 days', null);

        $this->assertAppPage($this->console()->getJson(route('admin.requests')), 'admin.requests')
            ->assertJsonPath('ending', [
                [
                    'personId' => (string) $this->user->id, 'person' => 'Alice Example', 'email' => 'alice@example.test',
                    'app' => 'Wiki', 'appId' => null, 'group' => 'Staff', 'groupId' => $staff->id,
                    'givenBy' => null, 'why' => null, 'until' => '2026-11-30T10:00:00+00:00', 'canExtend' => true,
                ],
                [
                    'personId' => (string) $this->dana->id, 'person' => 'Dana Reyes', 'email' => 'dana@example.test',
                    'app' => 'Payroll', 'appId' => $this->payroll->id, 'group' => null, 'groupId' => null,
                    'givenBy' => $this->owner->name, 'why' => 'Year-end close', 'until' => '2026-12-07T10:00:00+00:00', 'canExtend' => true,
                ],
            ]);
    }

    public function test_extend_gives_access_a_new_end_as_the_admin(): void
    {
        app(Groups::class)->create('staff', 'Staff', null);
        app(Members::class)->add('staff', $this->dana->email, '+3 days', null);
        app(Assignments::class)->assignPerson($this->payroll, $this->dana->email, '+3 days', null);
        $staff = GroupMember::query()->sole()->group_id;

        $this->console()->patchJson(route('admin.assignments.extend', ['client' => $this->payroll->id, 'person' => $this->dana->id]), ['until' => '2026-12-20T10:00:00Z'])
            ->assertJsonPath('message', 'Dana Reyes’s access to Payroll is extended.');
        $this->console()->patchJson(route('admin.members.extend', ['group' => $staff, 'person' => $this->dana->id]), ['until' => '2026-12-21T10:00:00Z'])
            ->assertJsonPath('message', 'Dana Reyes’s membership of Staff is extended.');

        $this->assertEquals(CarbonImmutable::parse('2026-12-20 10:00:00'), ClientAssignment::query()->sole()->expires_at);
        $this->assertEquals(CarbonImmutable::parse('2026-12-21 10:00:00'), GroupMember::query()->sole()->expires_at);
        $this->assertDatabaseHas('lanyard_audit_events', ['action' => 'assignment_expiry_set', 'user_id' => (string) $this->dana->id, 'actor_id' => (string) $this->owner->id]);
        $this->assertDatabaseHas('lanyard_audit_events', ['action' => 'member_expiry_set', 'user_id' => (string) $this->dana->id, 'actor_id' => (string) $this->owner->id]);
    }

    public function test_access_that_has_ended_or_an_end_in_the_past_is_not_extended(): void
    {
        app(Assignments::class)->assignPerson($this->payroll, $this->dana->email, '+1 hour', null);
        $route = route('admin.assignments.extend', ['client' => $this->payroll->id, 'person' => $this->dana->id]);

        $this->console()->patchJson($route, ['until' => '2026-11-27T09:00:00Z'])->assertJsonValidationErrors('until');

        ClientAssignment::query()->update(['ended_at' => now()]);
        $this->console()->patchJson($route, ['until' => '2026-12-20T10:00:00Z'])
            ->assertJsonValidationErrors(['until' => 'That access has ended. Give it again from the app’s page.']);
        $this->assertEquals(now()->addHour(), ClientAssignment::query()->sole()->expires_at);
    }

    public function test_a_group_scoped_access_admin_extends_only_their_groups_members(): void
    {
        $staff = app(Groups::class)->create('staff', 'Staff', null);
        $ops = app(Groups::class)->create('ops', 'Ops', null);
        app(Members::class)->add('staff', $this->dana->email, '+3 days', null);
        app(Members::class)->add('ops', $this->dana->email, '+3 days', null);
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($staff->id));

        $this->assertAppPage($this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->getJson(route('admin.requests')), 'admin.requests')
            ->assertJsonPath('ending.0.canExtend', true)->assertJsonPath('ending.1.canExtend', false);
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->patchJson(route('admin.members.extend', ['group' => $ops->id, 'person' => $this->dana->id]), ['until' => '2026-12-20T10:00:00Z'])
            ->assertForbidden();
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->patchJson(route('admin.members.extend', ['group' => $staff->id, 'person' => $this->dana->id]), ['until' => '2026-12-20T10:00:00Z'])
            ->assertOk();

        $this->assertEquals(now()->addDays(3), GroupMember::query()->where('group_id', $ops->id)->sole()->expires_at);
    }

    public function test_a_person_group_or_request_named_any_way_but_its_id_is_not_found(): void
    {
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());
        $staff = app(Groups::class)->create('staff', 'Staff', null);
        app(Members::class)->add('staff', $admin->email, '+3 days', null);
        app(Assignments::class)->assignPerson($this->payroll, $admin->email, '+3 days', null);
        $request = $this->ask($this->dana);

        foreach (["0{$admin->id}", "{$admin->id}abc"] as $person) {
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)
                ->patchJson("/api/admin/apps/{$this->payroll->id}/people/{$person}/until", ['until' => null])
                ->assertNotFound();
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)
                ->patchJson("/api/admin/groups/{$staff->id}/members/{$person}/until", ['until' => null])
                ->assertNotFound();
        }
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->patchJson("/api/admin/groups/0{$staff->id}/members/{$this->dana->id}/until", ['until' => null])
            ->assertNotFound();
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->postJson("/api/admin/apps/{$this->payroll->id}/requests/0{$request->id}/approve")
            ->assertNotFound();

        $this->assertEquals(now()->addDays(3), ClientAssignment::query()->sole()->expires_at);
        $this->assertEquals(now()->addDays(3), GroupMember::query()->sole()->expires_at);
        $this->assertSame(RequestState::Pending, $request->fresh()->state);
        $this->assertFalse(app(ConsoleAuthorizer::class)->allows((string) $admin->id, Ability::ManageAppAccess, RoleScope::client($this->payroll->id), "0{$admin->id}"));
    }

    public function test_access_given_directly_after_an_approval_ended_leaves_the_request_ended(): void
    {
        $request = $this->ask($this->dana);
        app(AccessRequests::class)->approve($request->id, (string) $this->owner->id, '+1 hour');
        $this->travel(2)->hours();
        app(Assignments::class)->assignPerson($this->payroll, $this->dana->email, null, null);

        $this->assertAppPage($this->console()->getJson(route('admin.requests')), 'admin.requests')
            ->assertJsonPath('counts.approved', 0)->assertJsonPath('counts.ended', 1);
    }

    public function test_access_ending_soon_shows_the_soonest_hundred(): void
    {
        $people = User::factory()->count(101)->create();

        foreach ($people as $i => $person) {
            app(Assignments::class)->assignPerson($this->payroll, $person->email, '+'.($i + 1).' hours', null);
        }

        $this->assertAppPage($this->console()->getJson(route('admin.requests')), 'admin.requests')
            ->assertJsonCount(100, 'ending')->assertJsonPath('ending.99.personId', (string) $people[99]->id);
    }

    private function ask(User $person, ?string $reason = null): AccessRequest
    {
        return app(AccessRequests::class)->request((string) $person->id, $this->payroll->id, $reason);
    }

    private function console(): static
    {
        return $this->actingAs($this->owner)->withAssurance(Assurance::AAL2);
    }

    private function activeAdmin(Role $role, RoleScope $scope): User
    {
        $admin = User::factory()->withSecondFactor()->create();
        $roles = app(AdminRoles::class);
        $roles->grant((string) $admin->id, $role, $scope, null);
        $roles->activate((string) $admin->id, $role, $scope, 240, 'Looking after the console');

        return $admin;
    }
}
