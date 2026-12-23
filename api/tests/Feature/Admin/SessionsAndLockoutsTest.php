<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Session\ArraySessionHandler;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Keyring\Enums\Assurance;
use Keyring\Models\FailureCount;
use Keyring\Risk\RiskLocks;
use Keyring\Sessions\RegisteredSession;
use Keyring\Sessions\Sessions;
use Lanyard\Access\Groups;
use Lanyard\Access\Members;
use Lanyard\Access\Models\Group;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Tests\Feature\Oidc\OidcTestCase;

/**
 * A person's sessions and lockouts in the console. An access admin ends one
 * of a person's sessions, or all of them, from the person's page; one over
 * a group, only its members'. The lockouts page lists who is refused for
 * too many failures in a row, and an access admin over everything, or an
 * owner, unlocks them: a scope can't bound whom it reaches, since a scoped
 * admin adds anyone to their group. Nobody acts on themselves, and only an
 * owner on an admin. Each is in the audit log, by the admin.
 */
class SessionsAndLockoutsTest extends OidcTestCase
{
    private const string TABLE = 'lanyard_audit_events';

    private User $owner;

    private User $dana;

    private Group $staff;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-11-27 10:00:00'));
        $this->owner = $this->activeAdmin(Role::Owner, RoleScope::everything(), ['name' => 'Sam Okafor', 'email' => 'sam@example.com']);
        $this->dana = User::factory()->withSecondFactor()->create(['name' => 'Dana Reyes', 'email' => 'dana@example.com']);
        $this->staff = app(Groups::class)->create('staff', 'Staff', null);
    }

    public function test_ending_one_of_a_persons_sessions_signs_that_browser_out_and_is_in_the_audit_log(): void
    {
        $laptop = $this->registerSession($this->dana, '203.0.113.9');
        $this->registerSession($this->dana, '198.51.100.7');
        $handle = app(Sessions::class)->handle($laptop);

        $this->console()->deleteJson(route('admin.sessions.destroy', [$this->dana->id, $handle]))
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes is signed out of that browser.');

        $this->assertSame(['198.51.100.7'], app(Sessions::class)->active($this->dana)->pluck('ip')->all());
        $row = DB::table(self::TABLE)->where('action', 'sessions_ended')->sole();
        $this->assertSame([(string) $this->dana->id, (string) $this->owner->id, '{"sessions":"one"}'], [$row->user_id, $row->actor_id, $row->details]);
        $this->assertSame('Sessions ended · Dana Reyes · one browser · by Sam Okafor', $this->assertAppPage($this->console()
            ->getJson(route('admin.activity', ['kind' => 'logout'])), 'admin.activity')->json('lines')[0]['text']);

        $this->console()->deleteJson(route('admin.sessions.destroy', [$this->dana->id, $handle]))->assertNotFound();
        $this->console()->deleteJson(route('admin.sessions.destroy', [$this->dana->id, 'x']))->assertNotFound();
        $this->console()->deleteJson(route('admin.sessions.destroy', [999, $handle]))->assertNotFound();
        $this->assertSame(1, DB::table(self::TABLE)->where('action', 'sessions_ended')->count());
    }

    public function test_signing_a_person_out_everywhere_ends_every_session_and_is_in_the_audit_log(): void
    {
        $this->registerSession($this->dana, '203.0.113.9');
        $this->registerSession($this->dana, '198.51.100.7');

        $this->console()->deleteJson(route('admin.sessions.destroy-all', $this->dana->id))
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes is signed out everywhere.');

        $this->assertCount(0, app(Sessions::class)->active($this->dana));
        $this->assertDatabaseHas(self::TABLE, ['action' => 'sessions_ended', 'user_id' => (string) $this->dana->id, 'actor_id' => (string) $this->owner->id, 'details' => '{"sessions":"all"}']);
        $this->assertSame('Sessions ended · Dana Reyes · everywhere · by Sam Okafor', $this->assertAppPage($this->console()
            ->getJson(route('admin.activity', ['kind' => 'logout'])), 'admin.activity')->json('lines')[0]['text']);
    }

    public function test_a_persons_page_offers_ending_their_sessions_to_who_may(): void
    {
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($this->staff->id));

        $this->console()->getJson(route('admin.people.show', $this->dana->id))->assertJsonPath('canEndSessions', true);
        $this->console()->getJson(route('admin.people.show', $this->owner->id))->assertJsonPath('canEndSessions', false);
        $this->flushSession();
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->getJson(route('admin.people.show', $this->dana->id))->assertJsonPath('canEndSessions', false);
    }

    public function test_the_lockouts_page_lists_who_is_locked_out_and_of_what(): void
    {
        $this->lock($this->dana, 'password', 'password');
        $this->travel(5)->minutes();
        $this->lock($this->dana, 'totp', (string) $this->dana->authenticators()->where('factor', 'totp')->value('id'), everywhere: true);
        $failing = User::factory()->create(['name' => 'Ruben Vos']);
        FailureCount::query()->forceCreate(['authenticatable_type' => $failing->getMorphClass(), 'authenticatable_id' => $failing->id, 'factor' => 'password', 'authenticator' => 'password', 'failures' => 3]);

        $this->assertAppPage($this->console()->getJson(route('admin.lockouts')), 'admin.lockouts')
            ->assertJsonPath('people', [[
                'id' => (string) $this->dana->id,
                'name' => 'Dana Reyes',
                'email' => 'dana@example.com',
                'locks' => [
                    ['factor' => 'password', 'everywhere' => false, 'since' => '2026-11-27T10:00:00+00:00'],
                    ['factor' => 'totp', 'everywhere' => true, 'since' => '2026-11-27T10:05:00+00:00'],
                ],
                'canUnlock' => true,
            ]]);
    }

    public function test_unlocking_lets_them_sign_in_again_and_is_in_the_audit_log(): void
    {
        $this->lock($this->dana, 'password', 'password');
        $this->lock($this->dana, 'totp', (string) $this->dana->authenticators()->where('factor', 'totp')->value('id'), everywhere: true);
        app(RiskLocks::class)->lock($this->dana, 600);

        $this->console()->postJson(route('admin.people.unlock', $this->dana->id))
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes can sign in again.');

        $this->assertSame(0, FailureCount::query()->where('authenticatable_id', $this->dana->id)->count());
        $this->assertFalse(app(RiskLocks::class)->locked($this->dana));
        $row = DB::table(self::TABLE)->where('action', 'account_unlocked')->sole();
        $this->assertSame([(string) $this->dana->id, (string) $this->owner->id, '{"factors":["password","totp"]}'], [$row->user_id, $row->actor_id, $row->details]);
        $this->assertSame('Account unlocked · Dana Reyes · password totp · by Sam Okafor', $this->assertAppPage($this->console()
            ->getJson(route('admin.activity', ['kind' => 'access'])), 'admin.activity')->json('lines')[0]['text']);
        $this->console()->getJson(route('admin.lockouts'))->assertJsonPath('people', []);

        $this->console()->postJson(route('admin.people.unlock', 999))->assertNotFound();
    }

    public function test_a_persons_page_shows_their_failures_in_a_row_and_unlocking_lifts_the_lock_a_few_in_a_minute_put_on_them(): void
    {
        foreach (range(1, 5) as $guess) {
            $this->signInAsDana('not-her-password')->assertSessionHasErrors('email');
        }
        // Locked out for a while, in Keyring's cache: her own password is refused as a wrong one is, and the lockouts page can't list it.
        $this->signInAsDana('password')->assertSessionHasErrors('email');
        $this->console()->getJson(route('admin.lockouts'))->assertJsonPath('people', []);

        $this->console()->getJson(route('admin.people.show', $this->dana->id))
            ->assertJsonPath('failures', [['factor' => 'password', 'inARow' => 5, 'lastAt' => '2026-11-27T10:00:00+00:00', 'refused' => false]])
            ->assertJsonPath('canUnlock', true);
        $this->console()->postJson(route('admin.people.unlock', $this->dana->id))
            ->assertOk()
            ->assertJsonPath('message', 'Dana Reyes can sign in again.');

        $row = DB::table(self::TABLE)->where('action', 'account_unlocked')->sole();
        $this->assertSame([(string) $this->dana->id, (string) $this->owner->id, '{"factors":["password"]}'], [$row->user_id, $row->actor_id, $row->details]);
        $this->console()->getJson(route('admin.people.show', $this->dana->id))->assertJsonPath('failures', []);
        $this->signInAsDana('password')->assertRedirect(route('keyring.login.challenge', absolute: false));
    }

    public function test_unlocking_lifts_the_lock_five_wrong_codes_in_a_minute_put_on_an_authenticator_app(): void
    {
        $totp = $this->dana->authenticators()->where('factor', 'totp')->sole();
        $code = $this->totpCode($totp);
        $wrong = substr($code, 0, -1).(((int) substr($code, -1) + 1) % 10);

        $this->signInAsDana('password')->assertRedirect(route('keyring.login.challenge', absolute: false));
        foreach (range(1, 5) as $guess) {
            $this->post(route('keyring.login.verify', 'totp'), ['code' => $wrong])->assertSessionHasErrors('code');
        }
        // Locked out for a while, in Keyring's cache: the code her app shows is refused as a wrong one is.
        $this->post(route('keyring.login.verify', 'totp'), ['code' => $code])->assertSessionHasErrors('code');
        $this->assertGuest();

        $this->console()->getJson(route('admin.people.show', $this->dana->id))
            ->assertJsonPath('failures', [['factor' => 'totp', 'inARow' => 5, 'lastAt' => '2026-11-27T10:00:00+00:00', 'refused' => false]])
            ->assertJsonPath('canUnlock', true);
        $this->console()->postJson(route('admin.people.unlock', $this->dana->id))->assertOk();

        $this->assertSame(0, FailureCount::query()->where('authenticatable_id', $this->dana->id)->count());
        $this->assertSame('{"factors":["totp"]}', DB::table(self::TABLE)->where('action', 'account_unlocked')->sole()->details);

        // Inside the minute that lock would have lasted, with the next code her app shows.
        $this->travel(30)->seconds();
        $this->signInAsDana('password')->assertRedirect(route('keyring.login.challenge', absolute: false));
        $this->post(route('keyring.login.verify', 'totp'), ['code' => $this->totpCode($totp)])->assertRedirect('/dashboard');
        $this->assertAuthenticatedAs($this->dana);
    }

    public function test_a_persons_page_offers_unlocking_to_who_may(): void
    {
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($this->staff->id));
        app(Members::class)->add('staff', 'dana@example.com', null, null);

        $this->console()->getJson(route('admin.people.show', $this->dana->id))->assertJsonPath('canUnlock', true);
        $this->console()->getJson(route('admin.people.show', $this->owner->id))->assertJsonPath('canUnlock', false);
        $this->flushSession();
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)
            ->getJson(route('admin.people.show', $this->dana->id))->assertJsonPath('canUnlock', false);
    }

    public function test_a_group_scoped_access_admin_adds_a_person_and_may_end_their_sessions_but_is_refused_their_unlock(): void
    {
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($this->staff->id));
        $as = fn () => $this->actingAs($admin)->withAssurance(Assurance::AAL2);
        $this->registerSession($this->dana, '203.0.113.9');
        $this->lock($this->dana, 'password', 'password');

        $as()->deleteJson(route('admin.sessions.destroy-all', $this->dana->id))->assertForbidden();
        $as()->postJson(route('admin.members.store', $this->staff->id), ['email' => 'dana@example.com'])->assertOk();
        $as()->postJson(route('admin.people.unlock', $this->dana->id))->assertForbidden();
        $as()->getJson(route('admin.lockouts'))->assertJsonPath('people.0.canUnlock', false);
        $as()->deleteJson(route('admin.sessions.destroy-all', $this->dana->id))->assertOk();

        $this->assertCount(0, app(Sessions::class)->active($this->dana));
        $this->assertSame(1, FailureCount::query()->where('authenticatable_id', $this->dana->id)->count());
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'account_unlocked']);
    }

    public function test_an_access_admin_is_refused_acting_on_an_app_admin(): void
    {
        $ruben = User::factory()->withSecondFactor()->create(['name' => 'Ruben Vos']);
        app(AdminRoles::class)->grant((string) $ruben->id, Role::AppAdmin, RoleScope::everything(), null);
        $this->registerSession($ruben, '203.0.113.9');
        $this->lock($ruben, 'password', 'password');
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());
        $as = fn () => $this->actingAs($admin)->withAssurance(Assurance::AAL2);

        $as()->postJson(route('admin.people.unlock', $ruben->id))->assertForbidden();
        $as()->deleteJson(route('admin.sessions.destroy-all', $ruben->id))->assertForbidden();
        $this->assertCount(1, app(Sessions::class)->active($ruben));
        $this->assertSame(1, FailureCount::query()->where('authenticatable_id', $ruben->id)->count());

        $this->flushSession();
        $this->console()->postJson(route('admin.people.unlock', $ruben->id))->assertOk();
        $this->assertSame(0, FailureCount::query()->where('authenticatable_id', $ruben->id)->count());
    }

    public function test_nobody_ends_their_own_sessions_or_unlocks_themselves(): void
    {
        $this->console()->deleteJson(route('admin.sessions.destroy-all', $this->owner->id))->assertForbidden();
        $this->console()->postJson(route('admin.people.unlock', $this->owner->id))->assertForbidden();
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'sessions_ended']);
    }

    public function test_an_owner_or_oneself_named_any_way_but_the_id_keeps_their_sessions_and_locks(): void
    {
        $admin = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());
        $handle = app(Sessions::class)->handle($this->registerSession($this->owner, '203.0.113.9'));
        $this->lock($this->owner, 'password', 'password');
        $this->lock($admin, 'password', 'password');

        foreach (["0{$this->owner->id}", "{$this->owner->id}abc"] as $person) {
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)->deleteJson("/api/admin/people/{$person}/sessions/{$handle}")->assertNotFound();
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)->deleteJson("/api/admin/people/{$person}/sessions")->assertNotFound();
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)->postJson("/api/admin/people/{$person}/unlock")->assertNotFound();
        }
        $this->actingAs($admin)->withAssurance(Assurance::AAL2)->postJson("/api/admin/people/0{$admin->id}/unlock")->assertNotFound();

        $this->assertCount(1, app(Sessions::class)->active($this->owner));
        $this->assertSame(2, FailureCount::query()->whereNotNull('locked_at')->count());
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'sessions_ended']);
    }

    private function registerSession(User $user, string $ip): RegisteredSession
    {
        $request = Request::create('/', server: ['REMOTE_ADDR' => $ip]);
        $request->setLaravelSession(new Store('elsewhere', new ArraySessionHandler(120)));

        return app(Sessions::class)->start($request, $user, null, Assurance::AAL2);
    }

    /** As Keyring marks an authenticator refused at its cap: for browsers the account hasn't signed in from, or everywhere. */
    private function lock(User $user, string $factor, string $authenticator, bool $everywhere = false): void
    {
        FailureCount::query()->forceCreate([
            'authenticatable_type' => $user->getMorphClass(),
            'authenticatable_id' => $user->id,
            'factor' => $factor,
            'authenticator' => $authenticator,
            'failures' => 80,
            'known_failures' => $everywhere ? 20 : 0,
            'locked_at' => now(),
            'known_locked_at' => $everywhere ? now() : null,
        ]);
    }

    /** Dana signing in with her email address and this password, in a browser nobody is signed in to. */
    private function signInAsDana(string $password): TestResponse
    {
        $this->flushSession();
        $this->app->make('auth')->forgetGuards();

        return $this->post(route('login.store'), ['email' => 'dana@example.com', 'password' => $password]);
    }

    private function console(): static
    {
        return $this->actingAs($this->owner)->withAssurance(Assurance::AAL2);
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
