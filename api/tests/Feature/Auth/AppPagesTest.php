<?php

namespace Tests\Feature\Auth;

use App\Http\Middleware\FlashStatusForFullPageLoads;
use App\Http\Middleware\SendPageLoadsToTheApp;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Uri;
use Keyring\Events\FactorChallenged;
use Keyring\Models\Authenticator;
use Keyring\Models\Device;
use Tests\TestCase;

/**
 * Keyring's pages are the Nuxt app's: its routes answer JSON under /api, a
 * page load of one (an emailed link, Keyring's own redirects) lands on the
 * app's page at the same path without /api, its query kept, before anything
 * is done for it, and a guest is sent to the app's login page. A status
 * still reaches the page it sends the browser to.
 */
class AppPagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_emailed_link_opens_the_apps_page_with_its_query_and_its_signature_still_holds()
    {
        $user = User::factory()->create();
        $device = Device::query()->create([
            'authenticatable_type' => $user->getMorphClass(),
            'authenticatable_id' => $user->getKey(),
            'token_hash' => hash('sha256', 'a-device-token'),
            'name' => 'Firefox on Windows',
            'first_seen_at' => now(),
            'last_seen_at' => now(),
        ]);
        $link = Uri::of($device->revokeUrl());
        $page = substr($link->path(), strlen('api/'));

        $this->assertStringStartsWith('api/devices/', $link->path());

        $this->get((string) $link)->assertRedirect('/'.$page.'?'.$link->query()->decode());

        // The app's page asks for its props with the same path under /api and
        // the same query, which the signature covers.
        $this->getJson('/api/'.$page.'?'.$link->query()->decode())
            ->assertOk()
            ->assertJsonPath('page', 'device-report')
            ->assertJsonPath('props.device', 'Firefox on Windows');
    }

    public function test_a_guest_is_sent_to_the_apps_login_page_and_back_afterwards()
    {
        $this->get('/api/admin/people')->assertRedirect('/login');
        $this->assertSame(url('/api/admin/people'), session('url.intended'));

        $this->getJson('/api/admin/people')->assertUnauthorized();
    }

    /**
     * Keyring's redirect to its challenge is a page load the app's page then
     * asks about: only that request presents the challenge.
     */
    public function test_a_challenge_is_presented_once_for_the_page_a_redirect_lands_on()
    {
        Event::fake([FactorChallenged::class]);
        $user = User::factory()->create();
        Authenticator::factory()->totp()->for($user, 'authenticatable')->create();

        $this->postJson(route('login.store'), ['email' => $user->email, 'password' => 'password'])
            ->assertStatus(202)
            ->assertJsonPath('redirect', url('/api/login/challenge'));

        $this->get('/api/login/challenge')->assertRedirect('/login/challenge');
        Event::assertNotDispatched(FactorChallenged::class);

        $this->getJson('/api/login/challenge')->assertOk()->assertJsonPath('props.factor', 'totp');
        Event::assertDispatchedTimes(FactorChallenged::class, 1);
    }

    /**
     * Nothing renders Keyring's pages any more: whatever isn't JSON and gets
     * past the redirect to the app's page is a 404, the four pages this app
     * adds props to included.
     */
    public function test_keyrings_pages_answer_only_json()
    {
        $this->withoutMiddleware(SendPageLoadsToTheApp::class);

        foreach (['/api/login', '/api/register', '/api/forgot-password'] as $page) {
            $this->get($page)->assertNotFound();
            $this->getJson($page)->assertOk();
        }
    }

    /**
     * Keyring flashes nothing for a JSON answer: the app keeps the message
     * for its next page. A page it loads in full can't be handed it, so the
     * status is flashed for the page's first request: a page Laravel still
     * renders, or any page once the app leaves one an emailed link opened.
     */
    public function test_a_status_for_a_page_the_app_loads_in_full_is_flashed_for_it()
    {
        // Where someone signed in verifies from the page their link opens.
        config(['keyring.registration.reveal_taken' => true]);
        $user = User::factory()->unverified()->create();
        $link = Uri::of(URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => sha1($user->email)], absolute: false));

        $this->actingAs($user)
            ->postJson('/'.$link->path(), ['expires' => (string) $link->query()->get('expires'), 'signature' => (string) $link->query()->get('signature')])
            ->assertOk()
            ->assertJsonPath('redirect', url('/dashboard?verified=1'))
            ->assertSessionHas('status', 'email-verified');

        $this->postJson(route('logout'));
        $device = $user->devices()->create(['token_hash' => hash('sha256', 'a-device-token'), 'name' => 'Firefox on Windows', 'first_seen_at' => now(), 'last_seen_at' => now()]);
        $report = Uri::of($device->revokeUrl());

        $this->postJson('/'.$report->path(), ['expires' => (string) $report->query()->get('expires'), 'signature' => (string) $report->query()->get('signature')])
            ->assertOk()
            ->assertJsonPath('page', 'login')
            ->assertSessionHas('status', 'device-reported');
    }

    /** Whichever route answers: what decides is whether Laravel renders the page the answer goes to. */
    public function test_a_status_is_flashed_for_a_page_laravel_renders_and_not_for_one_of_the_apps()
    {
        Route::middleware(['web', FlashStatusForFullPageLoads::class])
            ->post('/api/probe', fn (Request $request) => new JsonResponse(['status' => 'email-changed', 'redirect' => $request->input('redirect')]));

        $this->postJson('/api/probe', ['redirect' => url('/oauth/authorize')])->assertSessionHas('status', 'email-changed');
        $this->flushSession();
        $this->postJson('/api/probe', ['redirect' => url('/api/login')])->assertSessionMissing('status');
        $this->postJson('/api/probe', ['redirect' => url('/register')])->assertSessionMissing('status');
        $this->postJson('/api/probe', ['redirect' => url('/dashboard')])->assertSessionMissing('status');
    }

    /** The app's own page, reached without a full load, keeps the message itself. */
    public function test_a_status_for_one_of_the_apps_pages_is_not_flashed()
    {
        config(['registration.mode' => 'open']);

        $this->postJson(route('register.store'), ['name' => 'Ada', 'email' => 'ada@example.test', 'password' => 'a-long-new-passphrase', 'password_confirmation' => 'a-long-new-passphrase'])
            ->assertOk()
            ->assertJsonPath('status', 'registration-received')
            ->assertJsonPath('page', 'login')
            ->assertSessionMissing('status');
    }

    /** What was flashed for a page reaches the app's first request there, past the page load's redirect. */
    public function test_what_was_flashed_for_a_page_survives_the_redirect_to_the_apps_page()
    {
        // As a page visit's answer that flashed it left the session.
        $this->withSession(['status' => 'signed-out', '_flash' => ['old' => ['status'], 'new' => []]])
            ->get('/api/login')
            ->assertRedirect('/login');

        $this->getJson(route('session'))->assertJsonPath('status', 'signed-out');
    }
}
