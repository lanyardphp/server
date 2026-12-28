<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\DemoLocator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Keyring\Devices\HeaderLocator;
use Keyring\Models\Authenticator;
use Lanyard\Access\ClientAccess;
use Lanyard\Clients\ClientRegistrations;
use Lanyard\Clients\Clients;
use Lanyard\Models\Client;
use Lanyard\Subjects\Subjects;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_the_login_page()
    {
        $response = $this->get(route('dashboard'));
        $response->assertRedirect('/login');
    }

    public function test_authenticated_users_can_visit_the_dashboard()
    {
        $user = User::factory()->withSecondFactor()->create();
        $this->actingAs($user);

        $response = $this->get(route('dashboard'));
        $response->assertOk();
    }

    /**
     * Some of the things to try depend on how the app was started.
     */
    public function test_the_dashboard_says_which_demo_settings_are_on()
    {
        $this->actingAs(User::factory()->withSecondFactor()->create());

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('demoSettings', [
                'locator' => null,
                'breachCheck' => ['signIns' => false],
                'emailPreviews' => false,
            ]);

        config(['keyring.devices.locator' => DemoLocator::class, 'keyring.passwords.uncompromised' => true]);

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('demoSettings.locator', 'demo')
            ->assertJsonPath('demoSettings.breachCheck', ['signIns' => true]);

        config(['keyring.devices.locator' => HeaderLocator::class]);

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')->assertJsonPath('demoSettings.locator', 'cloudflare');
    }

    /**
     * Your apps (Lanyard's launcher): the apps this account may open from
     * here, each linking to its initiate login URI with this IdP as iss, and
     * the apps it may ask to use, with its request's state. Asking from here
     * comes back here.
     */
    public function test_your_apps_lists_the_apps_to_open_and_those_to_ask_for_and_asking_comes_back_here()
    {
        config(['lanyard.issuer' => 'https://idp.example']);
        $user = User::factory()->withSecondFactor()->create();
        $wiki = $this->registerApp('Wiki', ClientAccess::Everyone, initiateLoginUri: 'https://wiki.test/auth/initiate-login');
        $this->registerApp('Mail', ClientAccess::Everyone);
        $payroll = $this->registerApp('Payroll', ClientAccess::Assigned, requestable: true);
        $this->registerApp('Hidden', ClientAccess::Assigned, initiateLoginUri: 'https://hidden.test/login');
        $this->actingAs($user);

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('yourApps', [
                'open' => [['clientId' => $wiki->id, 'name' => 'Wiki', 'url' => 'https://wiki.test/auth/initiate-login?iss=https%3A%2F%2Fidp.example']],
                'requestable' => [['clientId' => $payroll->id, 'name' => 'Payroll', 'requestState' => null]],
            ]);

        $this->post(route('lanyard.access-requests'), ['client_id' => $payroll->id])
            ->assertStatus(303)
            ->assertRedirect('/dashboard');

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('yourApps.requestable', [['clientId' => $payroll->id, 'name' => 'Payroll', 'requestState' => 'pending']]);
    }

    /**
     * The Nuxt app asks as JSON (a fetch() can't show the redirect Lanyard's
     * own route answers with), and the list then shows the request.
     */
    public function test_asking_from_the_app_answers_as_json_and_the_list_then_shows_it_pending()
    {
        $payroll = $this->registerApp('Payroll', ClientAccess::Assigned, requestable: true);
        $this->actingAs(User::factory()->withSecondFactor()->create());

        $this->postJson(route('access-requests'), ['client_id' => $payroll->id])->assertNoContent();

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('yourApps.requestable', [['clientId' => $payroll->id, 'name' => 'Payroll', 'requestState' => 'pending']]);
    }

    /**
     * An app the person can't ask for is refused the same way whatever the
     * reason, and asking counts against Lanyard's limit per person, as the
     * no-access page's form does.
     */
    public function test_asking_from_the_app_is_refused_for_an_app_that_cant_be_asked_for_and_past_the_limit()
    {
        $mail = $this->registerApp('Mail', ClientAccess::Everyone);
        $payroll = $this->registerApp('Payroll', ClientAccess::Assigned, requestable: true);
        config(['lanyard.rate_limits.access_requests_per_person_per_hour' => 3]);
        $this->actingAs(User::factory()->withSecondFactor()->create());

        foreach ([$mail->id, 'no-such-app'] as $clientId) {
            $this->postJson(route('access-requests'), ['client_id' => $clientId])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('client_id');
        }

        $this->postJson(route('access-requests'), ['client_id' => $payroll->id])->assertNoContent();
        $this->postJson(route('access-requests'), ['client_id' => $payroll->id])->assertTooManyRequests();
    }

    /**
     * The launcher's session panel says when this session signed in, with
     * which factors and at what level, as Keyring counts them.
     */
    public function test_the_session_panel_says_when_and_how_this_session_signed_in()
    {
        $this->freezeSecond();
        $user = User::factory()->create();
        $totp = Authenticator::factory()->totp()->for($user, 'authenticatable')->create();

        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password']);
        $this->post(route('keyring.login.verify', 'totp'), ['code' => $this->totpCode($totp)])
            ->assertRedirect('/dashboard');

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('session', [
                'signedInAt' => now()->toIso8601String(),
                'factors' => ['password', 'totp'],
                'assurance' => 'AAL2',
                'lapsed' => false,
            ]);
    }

    /**
     * Past AAL2's idle limit (an hour) the session stays signed in at AAL1,
     * so the panel still says how it signed in, and that it holds less now.
     * Confirming both factors again brings AAL2 back, and the line goes.
     */
    public function test_the_session_panel_says_when_the_level_it_signed_in_at_has_lapsed()
    {
        $signedInAt = $this->freezeSecond();
        $user = User::factory()->create();
        $totp = Authenticator::factory()->totp()->for($user, 'authenticatable')->create();

        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password']);
        $this->post(route('keyring.login.verify', 'totp'), ['code' => $this->totpCode($totp)])
            ->assertRedirect('/dashboard');

        $this->travel(61)->minutes();

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('session', [
                'signedInAt' => $signedInAt->toIso8601String(),
                'factors' => ['password', 'totp'],
                'assurance' => 'AAL1',
                'lapsed' => true,
            ]);

        $this->get(route('security.edit'))->assertRedirect(route('keyring.confirm.challenge'));
        $this->postJson(route('keyring.confirm.verify', 'totp'), ['code' => $this->totpCode($totp)])->assertAccepted();
        $this->postJson(route('keyring.confirm.verify', 'password'), ['password' => 'password'])->assertOk();

        $this->getJson(route('dashboard'))
            ->assertJsonPath('session', [
                'signedInAt' => $signedInAt->toIso8601String(),
                'factors' => ['password', 'totp'],
                'assurance' => 'AAL2',
                'lapsed' => false,
            ]);
    }

    /**
     * Each app's letter shows when its person last signed in there, from
     * the grant, so the apps they signed in to carry the app's ID.
     */
    public function test_connected_apps_carry_their_client_id_for_the_letters()
    {
        $user = User::factory()->withSecondFactor()->create();
        $wiki = $this->registerApp('Wiki', ClientAccess::Everyone, initiateLoginUri: 'https://wiki.test/auth/initiate-login');
        app(Subjects::class)->grant($wiki, $user);

        $this->assertAppPage($this->actingAs($user)->getJson(route('dashboard')), 'dashboard')
            ->assertJsonPath('connectedApps.0.clientId', $wiki->id)
            ->assertJsonPath('connectedApps.0.name', 'Wiki');
    }

    public function test_your_apps_is_empty_without_apps_to_open_or_ask_for()
    {
        $this->registerApp('Mail', ClientAccess::Everyone);
        $this->actingAs(User::factory()->withSecondFactor()->create());

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard')->assertJsonPath('yourApps', ['open' => [], 'requestable' => []]);
    }

    /**
     * Everyone needs a second factor (the keyring.enrolled middleware), so
     * until they have one every page sends them to where they add it.
     */
    public function test_users_without_a_second_factor_are_sent_to_add_one()
    {
        $user = User::factory()->create();

        $this->actingAs($user)->get(route('dashboard'))
            ->assertRedirect('/settings/security')
            ->assertSessionHas('status', 'enroll-first');

        $this->actingAs($user)->getJson(route('dashboard'))
            ->assertForbidden()
            ->assertJson(['status' => 'enroll-first', 'redirect' => '/settings/security']);
    }

    /**
     * An emailed code is a step at sign in, not a second factor, and
     * recovery codes are only a way back in.
     */
    public function test_an_emailed_code_is_not_the_second_factor_everyone_needs()
    {
        $user = User::factory()->create();
        Authenticator::factory()->emailCode()->for($user, 'authenticatable')->create();

        $this->actingAs($user)->get(route('dashboard'))
            ->assertRedirect('/settings/security');
    }

    private function registerApp(string $name, ClientAccess $access, bool $requestable = false, ?string $initiateLoginUri = null): Client
    {
        $host = strtolower($name).'.test';

        return app(Clients::class)->register(app(ClientRegistrations::class)->make(
            name: $name,
            redirectUris: ["https://{$host}/auth/callback"],
            access: $access,
            requestable: $requestable,
            initiateLoginUri: $initiateLoginUri,
        ));
    }

    public function test_the_public_pages_stay_open_to_someone_who_still_has_to_add_one()
    {
        $user = User::factory()->create();

        $this->actingAs($user)->get(route('home'))->assertOk();
        $this->actingAs($user)->get(route('well-known.passkeys'))->assertOk();
    }
}
