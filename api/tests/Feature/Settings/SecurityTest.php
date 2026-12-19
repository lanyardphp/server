<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Session\ArraySessionHandler;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\Hash;
use Keyring\Activity\SecurityLog;
use Keyring\Enums\Assurance;
use Keyring\Facades\Keyring;
use Keyring\Models\Authenticator;
use Keyring\Sessions\RegisteredSession;
use Keyring\Sessions\Sessions;
use Tests\TestCase;

class SecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_security_page_needs_a_recent_verification()
    {
        $user = User::factory()->create();

        $this->actingAs($user)->freshAt(now()->subHour())
            ->get(route('security.edit'))
            ->assertRedirect(route('keyring.confirm.challenge'));
    }

    public function test_security_page_shows_sign_in_methods_and_devices()
    {
        $user = User::factory()->create();
        $totp = Authenticator::factory()->totp()->for($user, 'authenticatable')->create(['name' => '1Password']);

        $this->assertAppPage($this->actingAs($user)->withAssurance(Assurance::AAL2)->getJson(route('security.edit')), 'security.edit')
            ->assertOk()
            ->assertJsonPath('authenticators.0.id', $totp->id)
            ->assertJsonPath('authenticators.0.name', '1Password')
            ->assertJsonPath('assurance', 'AAL2')
            ->assertJsonPath('hasSecondFactor', true)
            ->assertJsonPath('mustChangePassword', false)
            ->assertJsonStructure(['enrollable', 'devices', 'activity'])
            ->assertJsonCount(1, 'sessions');
    }

    public function test_security_page_lists_every_session()
    {
        $user = User::factory()->withSecondFactor()->create();

        $elsewhere = $this->signedInElsewhere($user, ['REMOTE_ADDR' => '203.0.113.7', 'HTTP_USER_AGENT' => 'Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko/20100101 Firefox/130.0']);

        // The list is most recently active first, and this session is.
        $this->travel(5)->minutes();

        $this->assertAppPage($this->actingAs($user)->withAssurance(Assurance::AAL2)->getJson(route('security.edit')), 'security.edit')
            ->assertOk()
            ->assertJsonCount(2, 'sessions')
            ->assertJsonPath('sessions.0.current', true)
            ->assertJsonPath('sessions.1.current', false)
            ->assertJsonPath('sessions.1.name', 'Firefox on Windows')
            ->assertJsonPath('sessions.1.ip', '203.0.113.7')
            // A handle for DELETE /user/sessions/{id}, never the record's own ID.
            ->assertJsonPath('sessions.1.id', fn (string $handle) => $handle !== $elsewhere->id && strlen($handle) === 64);
    }

    /**
     * Each entry says what it can: the factors a sign in used, the device or
     * browser, and the details Keyring logged with it. Nothing else from
     * its meta is passed on.
     */
    public function test_recent_activity_says_how_and_where()
    {
        $user = User::factory()->create();

        $this->withServerVariables(['HTTP_USER_AGENT' => 'Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko/20100101 Firefox/130.0'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => 'password']);
        $this->post(route('logout'));
        $this->travel(1)->minute();
        app(SecurityLog::class)->record('session_ended', $user, meta: ['reason' => 'idle', 'unlisted' => 'x']);

        $this->assertAppPage($this->actingAs($user)->withAssurance(Assurance::AAL2)->getJson(route('security.edit')), 'security.edit')
            ->assertJsonPath('activity.0.type', 'session_ended')
            ->assertJsonPath('activity.0.meta', ['reason' => 'idle'])
            ->assertJsonPath('activity', fn ($activity) => collect($activity)->contains(fn (array $event) => $event['type'] === 'signed_in'
                && $event['meta'] === ['factors' => ['password']]
                && $event['device'] === 'Firefox on Windows'))
            ->assertJsonPath('activity', fn ($activity) => collect($activity)->contains(fn (array $event) => $event['type'] === 'new_device'
                && $event['device'] === 'Firefox on Windows'));
    }

    public function test_one_session_can_be_ended_by_its_handle()
    {
        $user = User::factory()->withSecondFactor()->create();
        $sessions = app(Sessions::class);
        $elsewhere = $this->signedInElsewhere($user);

        $this->actingAs($user)->withAssurance(Assurance::AAL2)
            ->deleteJson(route('keyring.sessions.destroy', $sessions->handle($elsewhere)))
            ->assertOk()
            ->assertJson(['status' => 'session-revoked']);

        $this->assertNotNull($sessions->registry()->find($elsewhere->id)?->revokedAt);
        $this->assertAuthenticatedAs($user);
    }

    public function test_signing_out_other_sessions_keeps_this_one()
    {
        $user = User::factory()->withSecondFactor()->create();
        $sessions = app(Sessions::class);
        $elsewhere = $this->signedInElsewhere($user);

        $this->actingAs($user)->withAssurance(Assurance::AAL2)
            ->deleteJson(route('keyring.sessions.destroy-others'))
            ->assertOk()
            ->assertJson(['status' => 'sessions-revoked']);

        $this->assertNotNull($sessions->registry()->find($elsewhere->id)?->revokedAt);
        $this->assertAuthenticatedAs($user);
        $this->assertCount(1, $sessions->active($user));
    }

    /**
     * The checkbox next to the sign-in methods: Keyring only ends the other
     * sessions with a change when the request asks.
     */
    public function test_removing_a_sign_in_method_can_sign_out_the_other_sessions()
    {
        $user = User::factory()->withSecondFactor()->create();
        $extra = Authenticator::factory()->totp()->for($user, 'authenticatable')->create(['name' => 'Old phone']);
        $sessions = app(Sessions::class);
        $kept = $this->signedInElsewhere($user);

        $this->actingAs($user)->withAssurance(Assurance::AAL2)
            ->deleteJson(route('keyring.authenticators.destroy', $extra), ['sign_out_others' => false])
            ->assertOk();

        $this->assertNull($sessions->registry()->find($kept->id)?->revokedAt);

        $another = Authenticator::factory()->totp()->for($user, 'authenticatable')->create(['name' => 'Older phone']);

        $this->deleteJson(route('keyring.authenticators.destroy', $another), ['sign_out_others' => true])
            ->assertOk();

        $this->assertNotNull($sessions->registry()->find($kept->id)?->revokedAt);
        $this->assertAuthenticatedAs($user);
    }

    /**
     * Changing sign-in methods takes the strongest proof the account counts
     * on, which is what it has had for a week. With a security key that's
     * the key: a password and an authenticator app's code aren't enough.
     */
    public function test_someone_with_a_security_key_has_to_use_it_to_reach_the_security_page()
    {
        $user = User::factory()->create();
        $totp = Authenticator::factory()->totp()->default()->for($user, 'authenticatable')->create(['created_at' => now()->subMonth()]);
        $key = Authenticator::factory()->securityKey()->for($user, 'authenticatable')->create(['name' => 'YubiKey', 'created_at' => now()->subMonth()]);

        $this->actingAs($user)->verifiedWith($totp)
            ->get(route('security.edit'))
            ->assertRedirect(route('keyring.confirm.challenge'));

        $this->assertKeyringPage($this->getJson(route('keyring.confirm.challenge')), 'confirm')
            ->assertJsonPath('props.purpose', 'confirm')
            ->assertJsonPath('props.factor', 'security-key')
            ->assertJsonPath('props.authenticator.name', 'YubiKey');

        $this->postJson(route('keyring.authenticators.store', 'totp'))->assertStatus(423);
        $this->deleteJson(route('keyring.authenticators.destroy', $totp))->assertStatus(423);

        $this->actingAs($user)->verifiedWith($key)
            ->get(route('security.edit'))
            ->assertOk();
    }

    /**
     * A key added this week may be whoever got in's own, so it doesn't
     * raise what changing sign-in methods takes until it's a week old.
     */
    public function test_a_security_key_added_this_week_doesnt_raise_what_the_security_page_takes()
    {
        $user = User::factory()->create();
        $totp = Authenticator::factory()->totp()->default()->for($user, 'authenticatable')->create(['created_at' => now()->subMonth()]);
        Authenticator::factory()->securityKey()->for($user, 'authenticatable')->create(['name' => 'YubiKey']);

        $this->actingAs($user)->verifiedWith($totp)
            ->get(route('security.edit'))
            ->assertOk();
    }

    public function test_the_page_says_when_a_second_factor_is_still_needed()
    {
        $user = User::factory()->create();
        $emailCode = Authenticator::factory()->emailCode()->for($user, 'authenticatable')->create();

        // Getting in takes what the account has: the password and a code.
        $this->assertAppPage($this->actingAs($user)->verifiedWith($emailCode)->getJson(route('security.edit')), 'security.edit')
            ->assertOk()
            ->assertJsonPath('hasSecondFactor', false);

        Authenticator::factory()->totp()->for($user, 'authenticatable')->create();

        $this->assertAppPage($this->actingAs($user->fresh())->withAssurance(Assurance::AAL2)->getJson(route('security.edit')), 'security.edit')
            ->assertJsonPath('hasSecondFactor', true);
    }

    /**
     * Keyring::requirePasswordChange() holds the user on this page, which is
     * keyring.password_change_url, until the password changes.
     */
    public function test_a_user_who_must_change_their_password_is_held_on_the_security_page()
    {
        $user = User::factory()->withSecondFactor()->create();
        Keyring::requirePasswordChange($user, 'Reported phished.');

        $this->actingAs($user)->withAssurance(Assurance::AAL2)
            ->get(route('dashboard'))
            ->assertRedirect('/settings/security')
            ->assertSessionHas('status', 'change-password');

        $this->getJson(route('session'))->assertJsonPath('statusMessage', __('keyring::status.change-password'));
        $this->getJson(route('security.edit'))
            ->assertOk()
            ->assertJsonPath('mustChangePassword', true);

        $this->from(route('security.edit'))
            ->put(route('user-password.update'), [
                'current_password' => 'password',
                'password' => 'a-long-new-passphrase',
                'password_confirmation' => 'a-long-new-passphrase',
            ])
            ->assertSessionHasNoErrors();

        $this->assertFalse(Keyring::requiresPasswordChange($user->refresh()));
        $this->get(route('dashboard'))->assertOk();
    }

    /**
     * The page's data stays open to whoever Keyring holds there, as the page
     * itself does: someone yet to add a second factor gets all of it, and
     * someone who has to choose a new password gets it without the devices
     * and sessions, which Keyring won't list or end until they have.
     */
    public function test_someone_held_on_the_security_page_still_gets_its_data()
    {
        $withoutSecondFactor = User::factory()->create();

        $this->actingAs($withoutSecondFactor)->withAssurance(Assurance::AAL1)
            ->getJson(route('dashboard'))
            ->assertForbidden()
            ->assertJsonPath('status', 'enroll-first');
        $this->assertAppPage($this->getJson(route('security.edit')), 'security.edit')
            ->assertJsonPath('hasSecondFactor', false)
            ->assertJsonCount(1, 'sessions');

        $held = User::factory()->withSecondFactor()->create();
        Keyring::requirePasswordChange($held, 'Reported phished.');
        $this->flushSession();
        $this->app['auth']->forgetGuards();

        $this->actingAs($held)->withAssurance(Assurance::AAL2)
            ->getJson(route('dashboard'))
            ->assertForbidden()
            ->assertJsonPath('status', 'change-password');
        $this->getJson(route('security.edit'))
            ->assertOk()
            ->assertJsonPath('mustChangePassword', true)
            ->assertJsonStructure(['authenticators', 'enrollable', 'activity', 'assurance', 'hasSecondFactor'])
            ->assertJsonMissingPath('sessions')
            ->assertJsonMissingPath('devices');
        $this->getJson(route('keyring.sessions.index'))->assertForbidden()->assertJsonPath('status', 'change-password');
    }

    /**
     * The account signed in from another browser, with a session of its own.
     *
     * @param  array<string, string>  $server
     */
    private function signedInElsewhere(User $user, array $server = []): RegisteredSession
    {
        $request = Request::create('/', server: $server);
        $request->setLaravelSession(new Store('elsewhere', new ArraySessionHandler(120)));

        return app(Sessions::class)->start($request, $user, null, Assurance::AAL2);
    }

    public function test_password_can_be_updated()
    {
        $user = User::factory()->create();

        $this->actingAs($user)->withAssurance(Assurance::AAL1)
            ->from(route('security.edit'))
            ->put(route('user-password.update'), [
                'current_password' => 'password',
                'password' => 'a-long-new-passphrase',
                'password_confirmation' => 'a-long-new-passphrase',
            ])
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('security.edit'));

        $this->assertTrue(Hash::check('a-long-new-passphrase', $user->refresh()->password));
    }

    /**
     * Keyring lets someone whose passkey signs in without it remove their
     * password. Nothing here offers that, and from a stolen session it
     * would leave the account passwordless, so the route isn't there.
     */
    public function test_the_password_cant_be_removed()
    {
        $user = User::factory()->create();
        $passkey = Authenticator::factory()->passkey()->for($user, 'authenticatable')->create(['created_at' => now()->subMonth()]);

        $this->actingAs($user)->verifiedWith($passkey)
            ->deleteJson(route('user-password.destroy'), ['current_password' => 'password'])
            ->assertNotFound();

        $this->assertTrue(Hash::check('password', (string) $user->refresh()->password));
    }

    public function test_correct_password_must_be_provided_to_update_password()
    {
        $user = User::factory()->create();

        $this->actingAs($user)->withAssurance(Assurance::AAL1)
            ->from(route('security.edit'))
            ->put(route('user-password.update'), [
                'current_password' => 'wrong-password',
                'password' => 'a-long-new-passphrase',
                'password_confirmation' => 'a-long-new-passphrase',
            ])
            ->assertSessionHasErrors('current_password');
    }
}
