<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Keyring\Enums\Assurance;
use Lanyard\Access\Groups;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Taking an admin role in the console, and ending it early. Someone
 * eligible activates one of their roles for one of the durations the page
 * offers, with a reason, after a verification in the last five minutes,
 * and may end it before its time; each is a row in the audit log by them.
 * Nobody activates or ends a role that isn't theirs.
 */
class AdminActivationTest extends TestCase
{
    use RefreshDatabase;

    private const string TABLE = 'lanyard_audit_events';

    private User $sam;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-12-23 10:00:00'));
        $this->sam = $this->eligible(Role::Owner, RoleScope::everything(), 'Sam Okafor');
    }

    public function test_activating_with_a_reason_takes_the_role_for_the_minutes_chosen_with_one_row_and_the_tag(): void
    {
        $this->console()->postJson(route('admin.activate.store'), ['role' => $this->roleId($this->sam), 'minutes' => 60, 'reason' => 'Adding the payroll app'])
            ->assertOk()
            ->assertJsonPath('message', 'Owner is active.');

        $row = DB::table(self::TABLE)->where('action', 'admin_role_activated')->sole();
        $this->assertSame([(string) $this->sam->id, (string) $this->sam->id, 'Adding the payroll app', ['role' => 'owner', 'active_until' => '2026-12-23T11:00:00Z', 'minutes' => 60]], [$row->user_id, $row->actor_id, $row->reason, json_decode((string) $row->details, true)]);
        $this->console()->getJson(route('admin.context'))
            ->assertJsonPath('adminRoles', [['role' => 'Owner', 'scope' => null, 'activeUntil' => '2026-12-23T11:00:00+00:00', 'active' => true]]);
        $this->console()->getJson(route('admin.home'))->assertOk();
    }

    public function test_the_page_offers_each_of_their_roles_by_name_and_an_hour_first(): void
    {
        $staff = app(Groups::class)->create('staff', 'Staff', null);
        app(AdminRoles::class)->grant((string) $this->sam->id, Role::AccessAdmin, RoleScope::group($staff->id), null);
        [$owner, $access] = app(AdminRoles::class)->of((string) $this->sam->id);
        app(AdminRoles::class)->activate((string) $this->sam->id, Role::AccessAdmin, RoleScope::group($staff->id), 15, 'Tidying Staff');

        $this->assertAppPage($this->console()->getJson(route('admin.activate')), 'admin.activate')->assertExactJson([
            'roles' => [
                ['id' => $owner->id, 'role' => 'Owner', 'label' => 'Owner', 'scope' => null, 'activeUntil' => null, 'active' => false],
                ['id' => $access->id, 'role' => 'Access admin', 'label' => 'Access admin for Staff', 'scope' => 'Staff', 'activeUntil' => '2026-12-23T10:15:00+00:00', 'active' => true],
            ],
            'durations' => [15, 60, 240],
            'preselected' => 60,
        ]);
    }

    /** @param  list<int>  $durations */
    #[DataProvider('longestActivations')]
    public function test_the_durations_stop_at_the_longest_activation_which_is_offered_itself(int $longest, array $durations, int $preselected): void
    {
        config(['lanyard.admin.max_activation' => $longest]);

        $this->console()->getJson(route('admin.activate'))
            ->assertJsonPath('durations', $durations)
            ->assertJsonPath('preselected', $preselected);
        $this->console()->postJson(route('admin.activate.store'), ['role' => $this->roleId($this->sam), 'minutes' => $longest, 'reason' => 'Adding the payroll app'])
            ->assertOk();
    }

    /** @return array<string, array{int, list<int>, int}> */
    public static function longestActivations(): array
    {
        return [
            'half an hour' => [30, [15, 30], 30],
            'ten minutes' => [10, [10], 10],
            'five hours' => [300, [15, 60, 240, 300], 60],
        ];
    }

    public function test_activating_is_refused_without_a_reason_or_for_minutes_the_page_doesnt_offer(): void
    {
        $role = $this->roleId($this->sam);

        foreach (['', '   '] as $reason) {
            $this->console()->postJson(route('admin.activate.store'), ['role' => $role, 'minutes' => 60, 'reason' => $reason])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('reason');
        }

        foreach ([30, 241, 0, 'an hour'] as $minutes) {
            $this->console()->postJson(route('admin.activate.store'), ['role' => $role, 'minutes' => $minutes, 'reason' => 'Adding the payroll app'])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('minutes');
        }

        // A form that doesn't ask for JSON is told the same, in JSON: there's no page to send it back to.
        $this->console()->post(route('admin.activate.store'), ['role' => $role, 'minutes' => 60])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('reason');

        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_activated']);
        $this->assertNull(app(AdminRoles::class)->of((string) $this->sam->id)[0]->activeUntil);
    }

    public function test_nobody_activates_or_ends_a_role_that_isnt_theirs_or_by_an_id_not_as_stored(): void
    {
        $dana = $this->eligible(Role::AccessAdmin, RoleScope::everything(), 'Dana Reyes');
        $danas = $this->roleId($dana);

        foreach ([$danas, 'x', '0'.$this->roleId($this->sam), '999'] as $role) {
            $this->console()->postJson(route('admin.activate.store'), ['role' => $role, 'minutes' => 60, 'reason' => 'Adding the payroll app'])
                ->assertNotFound();
        }

        app(AdminRoles::class)->activate((string) $dana->id, Role::AccessAdmin, RoleScope::everything(), 60, 'Looking after people');

        foreach ([$danas, 'x'] as $role) {
            $this->console()->deleteJson(route('admin.activate.end', $role))->assertNotFound();
        }

        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_activated', 'user_id' => (string) $this->sam->id]);
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_ended']);
        $this->assertNotNull(app(AdminRoles::class)->of((string) $dana->id)[0]->activeUntil);
    }

    public function test_activating_and_its_page_want_a_verification_from_the_last_five_minutes(): void
    {
        $body = ['role' => $this->roleId($this->sam), 'minutes' => 60, 'reason' => 'Adding the payroll app'];

        $this->console()->freshAt(now()->subMinutes(6))->getJson(route('admin.activate'))->assertStatus(423);
        $this->console()->freshAt(now()->subMinutes(6))->postJson(route('admin.activate.store'), $body)->assertStatus(423);
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'admin_role_activated']);

        $this->console()->freshAt(now()->subMinutes(4))->postJson(route('admin.activate.store'), $body)->assertOk();
    }

    public function test_ending_early_ends_it_once_with_one_row_and_closes_the_console(): void
    {
        app(AdminRoles::class)->activate((string) $this->sam->id, Role::Owner, RoleScope::everything(), 60, 'Adding the payroll app');
        $this->travel(10)->minutes();
        $role = $this->roleId($this->sam);

        $this->console()->deleteJson(route('admin.activate.end', $role))
            ->assertOk()
            ->assertJsonPath('message', 'Owner is no longer active.');
        $this->console()->deleteJson(route('admin.activate.end', $role))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role' => 'Owner isn’t active.']);

        $row = DB::table(self::TABLE)->where('action', 'admin_role_ended')->sole();
        $this->assertSame([(string) $this->sam->id, (string) $this->sam->id, ['role' => 'owner', 'active_until' => '2026-12-23T11:00:00Z', 'ended' => 'early']], [$row->user_id, $row->actor_id, json_decode((string) $row->details, true)]);
        $this->console()->getJson(route('admin.context'))->assertJsonPath('adminRoles.0.activeUntil', null);
        $this->console()->getJson(route('admin.home'))->assertForbidden()->assertJsonPath('reason', 'activate');
    }

    private function console(): static
    {
        return $this->actingAs($this->sam)->withAssurance(Assurance::AAL2);
    }

    private function eligible(Role $role, RoleScope $scope, string $name): User
    {
        $person = User::factory()->withSecondFactor()->create(['name' => $name]);
        app(AdminRoles::class)->grant((string) $person->id, $role, $scope, null);

        return $person;
    }

    /** The ID of the person's first eligibility, as the page names it in a form. */
    private function roleId(User $person): string
    {
        return (string) app(AdminRoles::class)->of((string) $person->id)[0]->id;
    }
}
