<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Session\ArraySessionHandler;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Keyring\Enums\Assurance;
use Keyring\Events\AuthenticatorRemoved;
use Keyring\KeyringManager;
use Keyring\Models\Authenticator;
use Keyring\Models\Device;
use Keyring\Sessions\Sessions;
use Lanyard\Access\Groups;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use RuntimeException;
use Tests\Feature\Oidc\OidcTestCase;

/**
 * Resetting a person's sign-in methods, for someone who lost their second
 * factor, from their page in the console or from the shell
 * (php artisan factors:reset). They're signed out everywhere and their
 * tokens end first, then every method but the password goes, recovery
 * codes and trusted devices with them, and all of it again until nothing
 * is left, so a session that signed in meanwhile can't keep one it added.
 * With a counted second factor gone (an authenticator app, a passkey or a
 * security key), a password as short as one beside it may be has to
 * change. Their next sign in asks for a new second factor. An access admin
 * over everything, or an owner, does it with a reason, after a
 * verification in the last five minutes; never on themselves, only an
 * owner on an admin, and an admin narrowed to a group never.
 */
class FactorResetTest extends OidcTestCase
{
    private const string TABLE = 'lanyard_audit_events';

    private const string RECOVERY_CODE = 'aaaa-aaaa-aaaa-aaaa-aaaa-aaaa-aa';

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        Http::fake();
        $this->owner = $this->activeAdmin(Role::Owner, RoleScope::everything(), ['name' => 'Sam Okafor', 'email' => 'sam@example.com']);
        // Alice has an authenticator app already (OidcTestCase), and these beside it.
        Authenticator::factory()->passkey()->for($this->user, 'authenticatable')->create();
        Authenticator::factory()->emailCode()->for($this->user, 'authenticatable')->create();
        Authenticator::factory()->recoveryCodes([self::RECOVERY_CODE])->for($this->user, 'authenticatable')->create();
    }

    public function test_a_reset_takes_every_method_but_the_password_signs_them_out_ends_their_tokens_and_is_in_the_audit_log(): void
    {
        $this->client->forceFill(['grant_types' => ['authorization_code', 'refresh_token']])->save();
        $tokens = $this->signedIn()->exchange($this->codeFor())->assertOk()->json();
        $this->registerSession($this->user);
        $device = Device::query()->create([
            'authenticatable_type' => $this->user->getMorphClass(),
            'authenticatable_id' => $this->user->id,
            'token_hash' => hash('sha256', 'a-trusted-browser'),
            'trusted_until' => now()->addDays(30),
        ]);

        $this->console()->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => 'Lost her phone'])
            ->assertOk()
            ->assertJsonPath('message', 'Alice Example’s sign-in methods are reset. They’re asked to add a second factor when they next sign in.');

        $this->assertSame([], $this->factorsOf($this->user));
        $this->assertNull($device->refresh()->trusted_until);
        $this->assertCount(0, app(Sessions::class)->active($this->user));
        $this->assertArrayHasKey('refresh_token', $tokens);
        $this->assertSame(0, DB::table('lanyard_access_tokens')->where(['user_id' => (string) $this->user->id, 'revoked' => false])->count());
        $this->assertSame(0, DB::table('lanyard_refresh_tokens')->where(['user_id' => (string) $this->user->id, 'revoked' => false])->count());
        // A credential change for the authenticator app and the passkey: CAEP has no word for an emailed code or recovery codes.
        $this->assertSame(2, DB::table('lanyard_security_events')->where(['type' => 'credential.changed', 'user_id' => (string) $this->user->id])->count());
        $this->assertTrue(app(KeyringManager::class)->requiresPasswordChange($this->user));

        $row = DB::table(self::TABLE)->where('action', 'factors_reset')->sole();
        $this->assertSame(
            [(string) $this->user->id, (string) $this->owner->id, 'Lost her phone', '{"factors":["email-code","passkey","recovery","totp"]}'],
            [$row->user_id, $row->actor_id, $row->reason, $row->details],
        );
        $this->assertSame(
            'Sign-in methods reset · Alice Example · email-code passkey recovery totp · by Sam Okafor',
            $this->assertAppPage($this->console()->getJson(route('admin.activity', ['kind' => 'access'])), 'admin.activity')->json('lines')[0]['text'],
        );
    }

    public function test_their_next_sign_in_asks_for_a_second_factor_and_no_recovery_code_works_even_once_they_have_one(): void
    {
        $this->console()->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => 'Lost her phone'])->assertOk();

        $this->signOut();
        $this->post(route('login.store'), ['email' => 'alice@example.test', 'password' => 'password']);
        $this->assertAuthenticatedAs($this->user);
        $this->get(route('dashboard'))->assertRedirect('/settings/security');
        $this->getJson(route('security.edit'))->assertJsonPath('hasSecondFactor', false);

        // They add an authenticator app, and the codes from before still let nobody in.
        Authenticator::factory()->totp()->default()->for($this->user, 'authenticatable')->create();
        $this->signOut();
        $this->post(route('login.store'), ['email' => 'alice@example.test', 'password' => 'password'])
            ->assertRedirect(route('keyring.login.challenge', absolute: false));
        $this->post(route('keyring.login.verify', 'recovery'), ['code' => self::RECOVERY_CODE]);
        $this->assertGuest();
        $this->assertSame(['totp'], $this->factorsOf($this->user));
    }

    public function test_a_method_added_and_a_session_started_while_the_methods_go_are_gone_afterwards(): void
    {
        $added = false;
        Event::listen(AuthenticatorRemoved::class, function () use (&$added) {
            if ($added) {
                return;
            }

            // Someone signed in with a method not yet removed, and adds one of their own.
            $added = true;
            $this->registerSession($this->user);
            Authenticator::factory()->securityKey()->for($this->user, 'authenticatable')->create();
        });

        $this->console()->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => 'Lost her phone'])->assertOk();

        $this->assertTrue($added);
        $this->assertSame([], $this->factorsOf($this->user));
        $this->assertCount(0, app(Sessions::class)->active($this->user));
        $this->assertSame('{"factors":["email-code","passkey","recovery","security-key","totp"]}', DB::table(self::TABLE)->where('action', 'factors_reset')->sole()->details);
    }

    public function test_methods_added_as_fast_as_they_go_stop_the_reset_short_of_saying_it_is_done(): void
    {
        Event::listen(AuthenticatorRemoved::class, fn () => Authenticator::factory()->securityKey()->for($this->user, 'authenticatable')->create());

        $this->withoutExceptionHandling();
        $this->expectException(RuntimeException::class);

        try {
            $this->console()->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => 'Lost her phone']);
        } finally {
            $this->assertDatabaseMissing(self::TABLE, ['action' => 'factors_reset']);
        }
    }

    public function test_a_password_is_held_for_a_change_only_when_a_counted_second_factor_went_and_one_beside_it_may_be_shorter(): void
    {
        $dana = User::factory()->create(['name' => 'Dana Reyes', 'email' => 'dana@example.com']);
        Authenticator::factory()->emailCode()->for($dana, 'authenticatable')->create();
        Authenticator::factory()->totp()->unconfirmed()->for($dana, 'authenticatable')->create();

        $this->console()->postJson(route('admin.people.factors.reset', $dana->id), ['reason' => 'Lost her phone'])->assertOk();

        $this->assertSame([], $this->factorsOf($dana));
        $this->assertFalse(app(KeyringManager::class)->requiresPasswordChange($dana), 'An emailed code and an unconfirmed app never let the password be shorter.');

        config(['keyring.passwords.min_with_mfa' => 15]);
        $this->console()->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => 'Lost her phone'])->assertOk();

        $this->assertSame([], $this->factorsOf($this->user));
        $this->assertFalse(app(KeyringManager::class)->requiresPasswordChange($this->user), 'A password beside a second factor was as long as one alone.');
    }

    public function test_a_password_is_held_for_a_change_when_their_only_second_factor_was_a_passkey_or_a_security_key(): void
    {
        foreach (['a passkey' => Authenticator::factory()->passkey(), 'a security key' => Authenticator::factory()->securityKey()] as $method => $factory) {
            $person = User::factory()->create();
            $factory->for($person, 'authenticatable')->create();

            $this->console()->postJson(route('admin.people.factors.reset', $person->id), ['reason' => 'Lost her key'])->assertOk();

            $this->assertSame([], $this->factorsOf($person));
            $this->assertTrue(app(KeyringManager::class)->requiresPasswordChange($person), "A password beside {$method} may be shorter.");
        }
    }

    public function test_a_reset_wants_a_reason_and_a_person_named_by_their_id(): void
    {
        foreach (['', str_repeat('a', 501)] as $reason) {
            $this->console()->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => $reason])->assertJsonValidationErrors('reason');
        }

        $this->console()->postJson(route('admin.people.factors.reset', 999), ['reason' => 'Lost her phone'])->assertNotFound();

        foreach (["0{$this->user->id}", "{$this->user->id}abc"] as $person) {
            $this->console()->postJson("/api/admin/people/{$person}/factors/reset", ['reason' => 'Lost her phone'])->assertNotFound();
        }

        $this->assertSame(['email-code', 'passkey', 'recovery', 'totp'], $this->factorsOf($this->user));
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'factors_reset']);
    }

    public function test_a_reset_wants_a_verification_from_the_last_five_minutes(): void
    {
        $this->console()->freshAt(now()->subMinutes(6))
            ->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => 'Lost her phone'])
            ->assertStatus(423);
        $this->assertSame(['email-code', 'passkey', 'recovery', 'totp'], $this->factorsOf($this->user));

        $this->console()->freshAt(now()->subMinutes(4))
            ->postJson(route('admin.people.factors.reset', $this->user->id), ['reason' => 'Lost her phone'])
            ->assertOk();
        $this->assertSame([], $this->factorsOf($this->user));
    }

    public function test_only_an_access_admin_over_everything_or_an_owner_resets_and_never_their_own_or_an_admins_unless_an_owner(): void
    {
        $staff = app(Groups::class)->create('staff', 'Staff', null);
        $groupAdmin = $this->activeAdmin(Role::AccessAdmin, RoleScope::group($staff->id));
        $appAdmin = $this->activeAdmin(Role::AppAdmin, RoleScope::everything());
        $accessAdmin = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());
        $eligible = User::factory()->withSecondFactor()->create();
        app(AdminRoles::class)->grant((string) $eligible->id, Role::AccessAdmin, RoleScope::group($staff->id), null);
        $reset = fn (User $admin, User $person) => $this->as($admin)->postJson(route('admin.people.factors.reset', $person->id), ['reason' => 'Lost her phone']);

        $reset($groupAdmin, $this->user)->assertForbidden();
        // Nor once they've put her in their group: a scope can't bound whom it reaches.
        $this->as($groupAdmin)->postJson(route('admin.members.store', $staff->id), ['email' => 'alice@example.test'])->assertOk();
        $reset($groupAdmin, $this->user)->assertForbidden();
        $this->as($groupAdmin)->getJson(route('admin.people.show', $this->user->id))->assertJsonPath('canResetFactors', false);
        $reset($appAdmin, $this->user)->assertForbidden();
        $reset($accessAdmin, $eligible)->assertForbidden();
        $this->as($accessAdmin)->getJson(route('admin.people.show', $eligible->id))->assertJsonPath('canResetFactors', false);
        $reset($accessAdmin, $accessAdmin)->assertForbidden();
        $reset($this->owner, $this->owner)->assertForbidden();
        $this->assertSame(['email-code', 'passkey', 'recovery', 'totp'], $this->factorsOf($this->user));
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'factors_reset']);

        $this->as($accessAdmin)->getJson(route('admin.people.show', $this->user->id))->assertJsonPath('canResetFactors', true);
        $reset($accessAdmin, $this->user)->assertOk();
        $reset($this->owner, $eligible)->assertOk();
        $this->assertSame([], $this->factorsOf($eligible));
    }

    public function test_the_shell_resets_them_as_the_console_does_with_no_one_named_as_doing_it(): void
    {
        $this->artisan('factors:reset', ['email' => 'alice@example.test', '--reason' => 'Lost her phone'])
            ->expectsOutputToContain('Every sign-in method of "alice@example.test" but the password is gone')
            ->assertSuccessful();

        $this->assertSame([], $this->factorsOf($this->user));
        $this->assertTrue(app(KeyringManager::class)->requiresPasswordChange($this->user));
        $row = DB::table(self::TABLE)->where('action', 'factors_reset')->sole();
        $this->assertSame([(string) $this->user->id, null, 'Lost her phone'], [$row->user_id, $row->actor_id, $row->reason]);

        $this->artisan('factors:reset', ['email' => 'nobody@example.test', '--reason' => 'Lost her phone'])
            ->expectsOutputToContain('Nobody signs in as "nobody@example.test"')
            ->assertFailed();
        $this->artisan('factors:reset', ['email' => 'sam@example.com'])
            ->expectsOutputToContain('Give a reason (--reason).')
            ->assertFailed();
        $this->assertSame(['totp'], $this->factorsOf($this->owner));
    }

    public function test_after_app_key_leaked_the_shell_takes_everyones_authenticator_apps_and_recovery_codes_and_leaves_the_rest(): void
    {
        $this->client->forceFill(['grant_types' => ['authorization_code', 'refresh_token']])->save();
        $this->signedIn()->exchange($this->codeFor())->assertOk();
        $this->registerSession($this->user);
        $dana = User::factory()->create(['name' => 'Dana Reyes', 'email' => 'dana@example.com']);
        Authenticator::factory()->passkey()->for($dana, 'authenticatable')->create();

        $this->artisan('factors:reset-everyone', ['factors' => ['totp', 'recovery'], '--reason' => 'APP_KEY leaked with a backup', '--force' => true])
            ->expectsOutputToContain('Removed totp and recovery from 2 people')
            ->assertSuccessful();

        // A passkey keeps nothing APP_KEY encrypted, and an emailed code nothing at all.
        $this->assertSame(['email-code', 'passkey'], $this->factorsOf($this->user));
        $this->assertSame([], $this->factorsOf($this->owner));
        $this->assertSame(['passkey'], $this->factorsOf($dana));
        $this->assertCount(0, app(Sessions::class)->active($this->user));
        $this->assertSame(0, DB::table('lanyard_access_tokens')->where(['user_id' => (string) $this->user->id, 'revoked' => false])->count());
        $this->assertSame(0, DB::table('lanyard_refresh_tokens')->where(['user_id' => (string) $this->user->id, 'revoked' => false])->count());
        $this->assertSame(
            [
                [(string) $this->user->id, null, 'APP_KEY leaked with a backup', '{"factors":["recovery","totp"]}'],
                [(string) $this->owner->id, null, 'APP_KEY leaked with a backup', '{"factors":["totp"]}'],
            ],
            DB::table(self::TABLE)->where('action', 'factors_reset')->orderBy('id')->get()->map(fn (object $row) => [$row->user_id, $row->actor_id, $row->reason, $row->details])->all(),
        );
    }

    public function test_an_authenticator_app_added_while_everyones_go_is_gone_afterwards_too(): void
    {
        $added = false;
        Event::listen(AuthenticatorRemoved::class, function () use (&$added) {
            if ($added) {
                return;
            }

            // Someone signed in with the leaked secret before it went, and sets up another.
            $added = true;
            Authenticator::factory()->totp()->for($this->user, 'authenticatable')->create();
        });

        $this->artisan('factors:reset-everyone', ['factors' => ['totp', 'recovery'], '--reason' => 'APP_KEY leaked with a backup', '--force' => true])
            ->assertSuccessful();

        $this->assertTrue($added);
        $this->assertSame(['email-code', 'passkey'], $this->factorsOf($this->user));
    }

    public function test_the_shell_takes_only_kinds_of_method_it_has_from_everyone_with_a_reason_once_asked(): void
    {
        foreach (['password', 'sms'] as $kind) {
            $this->artisan('factors:reset-everyone', ['factors' => ['totp', $kind], '--reason' => 'APP_KEY leaked', '--force' => true])
                ->expectsOutputToContain("\"{$kind}\"")
                ->assertFailed();
        }

        $this->artisan('factors:reset-everyone', ['factors' => ['totp'], '--force' => true])
            ->expectsOutputToContain('Give a reason (--reason).')
            ->assertFailed();
        $this->artisan('factors:reset-everyone', ['factors' => ['totp'], '--reason' => 'APP_KEY leaked'])
            ->expectsConfirmation('Remove totp from everyone who has one, and sign each of them out everywhere?', 'no')
            ->assertFailed();

        $this->assertSame(['email-code', 'passkey', 'recovery', 'totp'], $this->factorsOf($this->user));
        $this->assertSame(['totp'], $this->factorsOf($this->owner));
        $this->assertDatabaseMissing(self::TABLE, ['action' => 'factors_reset']);
    }

    public function test_after_the_hashes_leaked_the_shell_has_everyone_choose_a_new_password_with_a_reason_once_asked(): void
    {
        $keyring = app(KeyringManager::class);
        // Dana has a password and no other sign-in method.
        $dana = User::factory()->create(['name' => 'Dana Reyes', 'email' => 'dana@example.com']);

        $this->artisan('passwords:require-change', ['--force' => true])
            ->expectsOutputToContain('Give a reason (--reason).')
            ->assertFailed();
        $this->artisan('passwords:require-change', ['--reason' => 'A dump of the database leaked'])
            ->expectsConfirmation('Have everyone choose a new password when they next sign in?', 'no')
            ->assertFailed();
        $this->assertFalse($keyring->requiresPasswordChange($this->user));

        $this->artisan('passwords:require-change', ['--reason' => 'A dump of the database leaked', '--force' => true])
            ->expectsOutputToContain('Asked 3 people for a new password at their next sign in')
            ->assertSuccessful();

        $this->assertTrue($keyring->requiresPasswordChange($this->user));
        $this->assertTrue($keyring->requiresPasswordChange($this->owner));
        $this->assertSame([], $this->factorsOf($dana));
        $this->assertTrue($keyring->requiresPasswordChange($dana));
        $this->assertSame('A dump of the database leaked', DB::table('keyring_password_holds')->where('authenticatable_id', $this->user->id)->value('reason'));
        $this->assertSame(['email-code', 'passkey', 'recovery', 'totp'], $this->factorsOf($this->user));
    }

    public function test_the_shell_says_which_kinds_of_method_went(): void
    {
        $this->artisan('factors:reset', ['email' => 'alice@example.test', '--reason' => 'Lost her phone'])
            ->expectsOutputToContain('Removed: email-code, passkey, recovery, totp.')
            ->assertSuccessful();
        $this->artisan('factors:reset', ['email' => 'alice@example.test', '--reason' => 'Lost her phone again'])
            ->expectsOutputToContain('Removed: nothing, they had only a password.')
            ->assertSuccessful();
    }

    /** @return list<string> the kinds of the person's sign-in methods, by name */
    private function factorsOf(User $user): array
    {
        return array_values(Authenticator::query()->whereMorphedTo('authenticatable', $user)->orderBy('factor')->pluck('factor')->all());
    }

    private function registerSession(User $user): void
    {
        $request = Request::create('/', server: ['REMOTE_ADDR' => '203.0.113.9']);
        $request->setLaravelSession(new Store('elsewhere', new ArraySessionHandler(120)));
        app(Sessions::class)->start($request, $user, null, Assurance::AAL2);
    }

    private function signOut(): void
    {
        $this->flushSession();
        $this->app->make('auth')->forgetGuards();
    }

    private function console(): static
    {
        return $this->as($this->owner);
    }

    private function as(User $admin): static
    {
        $this->signOut();

        return $this->actingAs($admin)->withAssurance(Assurance::AAL2);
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
