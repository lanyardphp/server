<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Keyring\Enums\Assurance;
use Lanyard\Access\AccessReviews;
use Lanyard\Access\Assignments;
use Lanyard\Access\ClientAccess;
use Lanyard\Access\Groups;
use Lanyard\Access\Members;
use Lanyard\Access\Models\ClientAssignment;
use Lanyard\Access\Models\Group;
use Lanyard\Access\Models\GroupMember;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\Clients;
use Lanyard\Models\Client;
use Lanyard\Subjects\Subjects;
use Tests\Feature\Oidc\OidcTestCase;

/**
 * Access reviews in the console: an access admin over a group or an app
 * (or over everything, or an owner) starts a review of its members or its
 * people, and keeps or removes each, a removal with a reason; every active
 * role reads them. Nobody decides on their own access, only an owner on an
 * admin's, and a review or item is only reached under the group or app it
 * is of. After the deadline the unanswered are kept, and "Review again"
 * starts a new one of the same group or app.
 */
class ReviewsTest extends OidcTestCase
{
    private const string TABLE = 'lanyard_audit_events';

    private Group $staff;

    private Group $engineering;

    private Client $payroll;

    private User $sam;

    private User $dana;

    private User $lee;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-12-20 09:30:00'));
        $this->staff = app(Groups::class)->create('staff', 'Staff', null);
        $this->engineering = app(Groups::class)->create('engineering', 'Engineering', null);
        $this->payroll = $this->makeClient('Payroll', 'https://payroll.test', access: ClientAccess::Assigned);
        $this->dana = User::factory()->create(['name' => 'Dana Reyes', 'email' => 'dana@example.com']);
        $this->lee = User::factory()->create(['name' => 'Lee Chen', 'email' => 'lee@example.com']);
        app(Subjects::class)->grant($this->payroll, $this->dana);
        $this->travelTo(CarbonImmutable::parse('2026-12-23 10:00:00'));
        $this->sam = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($this->staff->id), ['name' => 'Sam Okafor', 'email' => 'sam@example.com']);

        foreach (['sam@example.com', 'dana@example.com', 'lee@example.com'] as $email) {
            app(Members::class)->add('staff', $email, null, null);
        }

        app(Members::class)->add('engineering', 'lee@example.com', null, null);
        app(Assignments::class)->assignGroup($this->payroll, 'staff', null, null);
        app(Assignments::class)->assignPerson($this->payroll, 'dana@example.com', null, null);
    }

    public function test_a_groups_review_fixes_its_members_with_their_last_sign_in_and_is_listed_and_shown(): void
    {
        $this->as($this->sam)->postJson(route('admin.groups.reviews.store', $this->staff->id))
            ->assertCreated()
            ->assertJsonPath('message', 'A review of Staff is started.');
        $review = $this->newest();

        $this->assertSame([[(string) $this->sam->id, null, $this->staff->id, ['review_id' => $review, 'deadline' => '2027-01-06T10:00:00Z', 'items' => 3]]], $this->rows('review_started'));
        $this->assertAppPage($this->as($this->sam)->getJson(route('admin.reviews')), 'admin.reviews')->assertExactJson([
            'reviews' => [['id' => $review, 'kind' => 'group', 'scopeId' => $this->staff->id, 'name' => 'Staff', 'startedAt' => '2026-12-23T10:00:00+00:00', 'startedBy' => 'Sam Okafor', 'deadline' => '2027-01-06T10:00:00+00:00', 'ended' => false, 'people' => 3, 'waiting' => 3]],
        ]);
        $this->assertAppPage($this->as($this->sam)->getJson(route('admin.reviews.show', $review)), 'admin.reviews.show')->assertExactJson([
            'review' => ['id' => $review, 'kind' => 'group', 'scopeId' => $this->staff->id, 'name' => 'Staff', 'startedAt' => '2026-12-23T10:00:00+00:00', 'startedBy' => 'Sam Okafor', 'deadline' => '2027-01-06T10:00:00+00:00', 'ended' => false],
            'items' => [
                $this->item($review, $this->dana, '2026-12-20T09:30:00+00:00', 'Payroll'),
                $this->item($review, $this->lee),
                // Their own: nobody decides on their own access.
                [...$this->item($review, $this->sam), 'canDecide' => false],
            ],
            'groups' => [],
            'canStart' => true,
        ]);
        $this->as($this->sam)->getJson(route('admin.groups.show', $this->staff->id))->assertJsonPath('canReview', true);
        $this->as($this->sam)->getJson(route('admin.groups.show', $this->engineering->id))->assertJsonPath('canReview', false);
    }

    public function test_every_active_role_reads_a_review_and_only_one_that_runs_reviews_over_it_starts_or_decides(): void
    {
        $review = $this->start($this->staff);
        $appAdmin = $this->activeAdmin(Role::AppAdmin, RoleScope::everything());
        $engineers = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($this->engineering->id));

        foreach ([$appAdmin, $engineers] as $admin) {
            $this->flushSession();
            $this->as($admin)->getJson(route('admin.reviews.show', $review))
                ->assertOk()
                ->assertJsonPath('canStart', false)
                ->assertJsonPath('items.0.canDecide', false);
            $this->as($admin)->postJson(route('admin.groups.reviews.store', $this->staff->id))->assertForbidden();
            $this->as($admin)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $this->itemOf($review, $this->dana)]), ['decision' => 'keep'])->assertForbidden();
        }

        $this->assertSame(1, DB::table(self::TABLE)->where('action', 'review_started')->count());
        $this->assertSame([], $this->rows('review_decided'));
    }

    public function test_nobody_decides_on_their_own_access(): void
    {
        $review = $this->start($this->staff);

        $this->as($this->sam)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $this->itemOf($review, $this->sam)]), ['decision' => 'keep'])
            ->assertForbidden();

        $this->assertSame([], $this->rows('review_decided'));
        $this->assertNull(app(AccessReviews::class)->item($this->itemOf($review, $this->sam))?->decision);
    }

    public function test_only_an_owner_decides_on_someone_who_may_take_an_admin_role(): void
    {
        app(AdminRoles::class)->grant((string) $this->dana->id, Role::AppAdmin, RoleScope::client($this->payroll->id), null);
        $review = $this->start($this->staff);
        $item = $this->itemOf($review, $this->dana);
        $everywhere = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());

        $this->as($everywhere)->getJson(route('admin.reviews.show', $review))->assertJsonPath('items.0.person', 'Dana Reyes')->assertJsonPath('items.0.canDecide', false);
        $this->as($everywhere)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $item]), ['decision' => 'keep'])->assertForbidden();
        $this->assertSame([], $this->rows('review_decided'));

        $this->flushSession();
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        $this->as($owner)->getJson(route('admin.reviews.show', $review))->assertJsonPath('items.0.canDecide', true);
        $this->as($owner)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $item]), ['decision' => 'keep'])
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes is kept.');
    }

    public function test_an_item_of_another_review_or_a_review_of_another_group_or_app_is_a_404(): void
    {
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        $staffs = $this->start($this->staff);
        $engineerings = $this->start($this->engineering);
        $danas = $this->itemOf($staffs, $this->dana);
        $decide = fn (string $route, array $parameters) => $this->as($owner)->postJson(route($route, $parameters), ['decision' => 'remove', 'reason' => 'Left the company'])->assertNotFound();

        // Staff's item under Engineering's review, Staff's review under Engineering or Payroll.
        $decide('admin.groups.reviews.decide', [$this->engineering->id, $engineerings, $danas]);
        $decide('admin.groups.reviews.decide', [$this->engineering->id, $staffs, $danas]);
        $decide('admin.apps.reviews.decide', [$this->payroll->id, $staffs, $danas]);

        foreach (['x', '999', '0'.$staffs] as $id) {
            $decide('admin.groups.reviews.decide', [$this->staff->id, $id, $danas]);
            $this->as($owner)->getJson(route('admin.reviews.show', $id))->assertNotFound();
        }

        foreach (['x', '999', '0'.$danas] as $id) {
            $decide('admin.groups.reviews.decide', [$this->staff->id, $staffs, $id]);
        }

        $this->as($owner)->postJson(route('admin.groups.reviews.store', 999))->assertNotFound();
        $this->as($owner)->postJson(route('admin.apps.reviews.store', 'no-such-app'))->assertNotFound();
        $this->assertSame([], $this->rows('review_decided'));
        $this->assertTrue(GroupMember::query()->where(['group_id' => $this->staff->id, 'user_id' => $this->dana->id])->exists());
    }

    public function test_a_removal_takes_them_out_of_the_group_in_rows_naming_the_review_the_reviewer_and_their_reason(): void
    {
        $this->as($this->sam)->postJson(route('admin.groups.reviews.store', $this->staff->id))->assertCreated();
        $review = $this->newest();
        $danas = $this->itemOf($review, $this->dana);
        $decide = fn (int $item, array $given) => $this->as($this->sam)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $item]), $given);

        $decide($danas, ['decision' => 'remove'])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $decide($danas, ['decision' => 'maybe', 'reason' => 'Left'])->assertUnprocessable()->assertJsonValidationErrors('decision');
        $decide($danas, ['decision' => 'remove', 'reason' => 'Moved to the Lisbon office'])
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes is removed from Staff.');
        $decide($danas, ['decision' => 'keep'])->assertUnprocessable()->assertJsonValidationErrors(['item' => 'It\'s been decided already (item).']);
        $decide($this->itemOf($review, $this->lee), ['decision' => 'keep'])->assertOk()->assertJsonPath('message', 'Lee Chen is kept.');

        $this->assertFalse(GroupMember::query()->where(['group_id' => $this->staff->id, 'user_id' => $this->dana->id])->exists());
        $this->assertSame([
            [(string) $this->sam->id, (string) $this->dana->id, $this->staff->id, ['review_id' => $review, 'item_id' => $danas, 'decision' => 'remove']],
            [(string) $this->sam->id, (string) $this->lee->id, $this->staff->id, ['review_id' => $review, 'item_id' => $this->itemOf($review, $this->lee), 'decision' => 'keep']],
        ], $this->rows('review_decided'));
        $this->assertSame(['Moved to the Lisbon office', null], DB::table(self::TABLE)->where('action', 'review_decided')->orderBy('id')->pluck('reason')->all());
        $this->assertSame([[(string) $this->sam->id, (string) $this->dana->id, $this->staff->id, ['group' => 'staff', 'review_id' => $review]]], $this->rows('member_removed'));
        $this->as($this->sam)->getJson(route('admin.reviews.show', $review))
            ->assertJsonPath('items.0', [...$this->item($review, $this->dana, '2026-12-20T09:30:00+00:00', 'Payroll'), 'decision' => 'remove', 'decidedBy' => 'Sam Okafor', 'decidedAt' => '2026-12-23T10:00:00+00:00', 'canDecide' => false]);

        $lines = $this->as($this->sam)->getJson(route('admin.activity', ['kind' => 'access']))->json('lines.*.text');
        $this->assertSame([
            'Review decided · Lee Chen · Staff · keep · by Sam Okafor',
            'Member removed · Dana Reyes · Staff · by Sam Okafor',
            'Review decided · Dana Reyes · Staff · remove · by Sam Okafor',
            'Review started · Staff · by Sam Okafor',
        ], array_slice($lines, 0, 4));
    }

    public function test_an_apps_review_lists_its_people_and_its_groups_each_with_its_newest_review_and_a_removal_unassigns(): void
    {
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything(), ['name' => 'Ola Berg']);
        $this->start($this->staff);
        $newest = $this->start($this->staff);
        $this->as($owner)->getJson(route('admin.apps.show', $this->payroll->id))->assertJsonPath('canReview', true);

        $this->as($owner)->postJson(route('admin.apps.reviews.store', $this->payroll->id))
            ->assertCreated()
            ->assertJsonPath('message', 'A review of Payroll is started.');
        $review = $this->newest();

        $this->as($owner)->getJson(route('admin.reviews.show', $review))
            ->assertJsonPath('review.kind', 'app')
            ->assertJsonPath('review.scopeId', $this->payroll->id)
            ->assertJsonPath('items', [$this->item($review, $this->dana, '2026-12-20T09:30:00+00:00', 'Payroll')])
            ->assertJsonPath('groups', [['id' => $this->staff->id, 'name' => 'Staff', 'reviewId' => $newest]]);
        $this->as($owner)->postJson(route('admin.apps.reviews.decide', [$this->payroll->id, $review, $this->itemOf($review, $this->dana)]), ['decision' => 'remove', 'reason' => 'Payroll is Staff’s now'])
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes is removed from Payroll.');

        $this->assertFalse(ClientAssignment::query()->where(['client_id' => $this->payroll->id, 'user_id' => $this->dana->id])->exists());
        $this->assertSame([[(string) $owner->id, (string) $this->dana->id, null, ['review_id' => $review]]], $this->rows('unassigned'));
        $this->assertSame($this->payroll->id, DB::table(self::TABLE)->where('action', 'unassigned')->value('client_id'));
    }

    public function test_an_apps_review_leaves_out_a_group_whose_assignment_to_the_app_expired(): void
    {
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        app(Assignments::class)->assignGroup($this->payroll, 'engineering', '+10 minutes', null);
        $review = app(AccessReviews::class)->start($this->payroll, null)->id;

        $this->as($owner)->getJson(route('admin.reviews.show', $review))->assertJsonPath('groups', [
            ['id' => $this->engineering->id, 'name' => 'Engineering', 'reviewId' => null],
            ['id' => $this->staff->id, 'name' => 'Staff', 'reviewId' => null],
        ]);
        $this->travel(11)->minutes();
        $this->as($owner)->getJson(route('admin.reviews.show', $review))->assertJsonPath('groups', [['id' => $this->staff->id, 'name' => 'Staff', 'reviewId' => null]]);
    }

    public function test_a_retired_apps_review_is_never_started_again(): void
    {
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        $ledger = $this->makeClient('Ledger', 'https://ledger.test', access: ClientAccess::Assigned);
        app(Assignments::class)->assignPerson($ledger, 'lee@example.com', null, null);
        $review = app(AccessReviews::class)->start($ledger, null)->id;
        app(Clients::class)->retire($ledger, null);

        $this->as($owner)->postJson(route('admin.apps.reviews.store', $ledger->id))->assertNotFound();
        $this->as($owner)->getJson(route('admin.reviews.show', $review))
            ->assertOk()
            ->assertJsonPath('items.0.person', 'Lee Chen')
            ->assertJsonPath('canStart', false);
        $this->as($owner)->getJson(route('admin.apps.show', $ledger->id))->assertOk()->assertJsonPath('canReview', false);
        $this->assertSame([$review], DB::table('lanyard_access_reviews')->where('client_id', $ledger->id)->pluck('id')->map(fn (mixed $id) => (int) $id)->all());
    }

    public function test_after_the_deadline_the_unanswered_are_kept_and_review_again_starts_afresh_with_a_new_deadline(): void
    {
        $review = $this->start($this->staff);
        $this->as($this->sam)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $this->itemOf($review, $this->dana)]), ['decision' => 'remove', 'reason' => 'Left the company'])->assertOk();
        $this->travel(15)->days();
        // A new session: the one from before the deadline has long ended, and so has Sam's role.
        $this->flushSession();
        app(AdminRoles::class)->activate((string) $this->sam->id, Role::AccessAdmin, RoleScope::group($this->staff->id), 240, 'Reviewing access');

        $this->as($this->sam)->getJson(route('admin.reviews.show', $review))
            ->assertJsonPath('review.ended', true)
            ->assertJsonPath('items.1', [...$this->item($review, $this->lee), 'decision' => 'keep', 'canDecide' => false]);
        $this->as($this->sam)->getJson(route('admin.reviews'))->assertJsonPath('reviews.0.waiting', 0)->assertJsonPath('reviews.0.ended', true);
        $this->as($this->sam)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $this->itemOf($review, $this->lee)]), ['decision' => 'remove', 'reason' => 'Late'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['item' => 'The review ended at 2027-01-06T10:00:00Z, and its unanswered people are kept (item).']);

        $this->as($this->sam)->postJson(route('admin.groups.reviews.store', $this->staff->id))->assertCreated();
        $again = $this->newest();

        $this->assertNotSame($review, $again);
        $this->as($this->sam)->getJson(route('admin.reviews.show', $again))
            ->assertJsonPath('review.kind', 'group')
            ->assertJsonPath('review.scopeId', $this->staff->id)
            ->assertJsonPath('review.deadline', '2027-01-21T10:00:00+00:00')
            ->assertJsonPath('review.ended', false)
            ->assertJsonPath('items', [$this->item($again, $this->lee), [...$this->item($again, $this->sam), 'canDecide' => false]]);
    }

    public function test_an_agent_is_named_with_its_documents_host_as_the_review_and_where_they_last_signed_in(): void
    {
        $owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        // An agent names itself, here after a registered app.
        $agent = Client::query()->forceCreate([
            'id' => 'https://agent.example/client.json',
            'name' => 'Payroll',
            'secret' => null,
            'redirect_uris' => ['http://127.0.0.1/callback'],
            'post_logout_redirect_uris' => [],
            'grant_types' => ['authorization_code'],
            'scopes' => ['openid'],
            'access' => ClientAccess::Assigned,
            'first_party' => false,
            'metadata_document' => true,
        ]);
        app(Assignments::class)->assignPerson($agent, 'lee@example.com', null, null);
        app(Subjects::class)->grant($agent, $this->lee);
        $review = app(AccessReviews::class)->start($agent, null)->id;

        $this->as($owner)->getJson(route('admin.reviews'))->assertJsonPath('reviews.0.name', 'Payroll (agent.example)');
        $this->as($owner)->getJson(route('admin.reviews.show', $review))
            ->assertJsonPath('review.name', 'Payroll (agent.example)')
            ->assertJsonPath('items', [$this->item($review, $this->lee, '2026-12-23T10:00:00+00:00', 'Payroll (agent.example)')]);
    }

    public function test_a_removal_without_a_reason_or_with_one_too_long_is_refused_as_the_consoles_other_reasons_are(): void
    {
        $review = $this->start($this->staff);
        $decide = fn (array $given) => $this->as($this->sam)->postJson(route('admin.groups.reviews.decide', [$this->staff->id, $review, $this->itemOf($review, $this->dana)]), $given);

        $decide(['decision' => 'remove', 'reason' => '   '])->assertUnprocessable()->assertJsonValidationErrors(['reason' => 'The reason field is required.']);
        $decide(['decision' => 'remove', 'reason' => str_repeat('a', AdminRoles::REASON_MAX_LENGTH + 1)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason' => 'The reason field must not be greater than 500 characters.']);
        $decide(['decision' => 'keep', 'reason' => str_repeat('a', AdminRoles::REASON_MAX_LENGTH + 1)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason' => 'The reason field must not be greater than 500 characters.']);

        $this->assertSame([], $this->rows('review_decided'));
        $this->assertTrue(GroupMember::query()->where(['group_id' => $this->staff->id, 'user_id' => $this->dana->id])->exists());
    }

    /** An item as the review's page shows it, undecided and the admin's to decide. */
    private function item(int $review, User $person, ?string $lastSignInAt = null, ?string $at = null): array
    {
        return [
            'id' => $this->itemOf($review, $person),
            'personId' => (string) $person->id,
            'person' => $person->name,
            'email' => $person->email,
            'lastSignInAt' => $lastSignInAt,
            'lastSignInApp' => $at,
            'decision' => null,
            'decidedBy' => null,
            'decidedAt' => null,
            'canDecide' => true,
        ];
    }

    private function itemOf(int $review, User $person): int
    {
        return (int) DB::table('lanyard_access_review_items')->where(['review_id' => $review, 'user_id' => (string) $person->id])->value('id');
    }

    private function start(Group $group): int
    {
        return app(AccessReviews::class)->start($group, null)->id;
    }

    private function newest(): int
    {
        return (int) DB::table('lanyard_access_reviews')->max('id');
    }

    /** @return list<array{string|null, string|null, int|null, array<string, mixed>}> the rows of the action: actor, person, group and details */
    private function rows(string $action): array
    {
        return DB::table(self::TABLE)->where('action', $action)->orderBy('id')->get()
            ->map(fn (object $row) => [$row->actor_id, $row->user_id, $row->group_id === null ? null : (int) $row->group_id, json_decode((string) $row->details, true)])->all();
    }

    private function as(User $admin): static
    {
        return $this->actingAs($admin)->withAssurance(Assurance::AAL2);
    }

    private function activeAdmin(Role $role, RoleScope $scope, array $attributes = []): User
    {
        $admin = User::factory()->withSecondFactor()->create($attributes);
        $roles = app(AdminRoles::class);
        $roles->grant((string) $admin->id, $role, $scope, null);
        $roles->activate((string) $admin->id, $role, $scope, 240, 'Reviewing access');

        return $admin;
    }
}
