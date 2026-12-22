<?php

namespace Tests\Feature\Oidc;

use Keyring\Facades\Keyring;
use Lanyard\Clients\Clients;
use Lanyard\Consent\Consents;
use Lanyard\Models\AuthCode;
use Lanyard\Models\Client;

/**
 * The consent page, which the Nuxt app shows (config/lanyard.php,
 * interactions.frontend): what it shows as JSON, never the authorize
 * request's parameters or a CSRF token; its answer only with this session's
 * CSRF token; and neither framed by anyone. Every path through consent is in
 * lanyard/lanyard's ConsentTest and HeadlessInteractionsTest.
 */
class ConsentTest extends OidcTestCase
{
    public function test_a_third_party_gets_the_page_in_this_apps_look_and_approving_gives_a_code(): void
    {
        $client = $this->thirdParty();
        $url = $this->authorizeUrl(client: $client);

        $handle = $this->handleFrom($this->signedIn()->get($url), 'consent');

        $this->interactionPage('consent', $handle)
            ->assertJsonPath('status', 200)
            ->assertJsonPath('client', ['name' => 'App T', 'host' => null])
            ->assertJsonPath('continue', false)
            ->assertJsonPath('app', null)
            ->assertJsonPath('scopes.1', ['name' => 'email', 'description' => 'See your email address', 'remembered' => false])
            ->assertJsonPath('redirectHost', 't.test')
            ->assertJsonMissingPath('consentUrl')
            ->assertJsonMissingPath('csrfToken')
            ->assertDontSee($client->id)
            ->assertDontSee('the-nonce');
        $this->assertSame(0, AuthCode::query()->count());

        $back = $this->answer('consent', $handle, ['decision' => 'allow'])->assertOk()->json('redirect');

        $this->assertArrayHasKey('code', $this->redirectQuery($this->get($back), $client));
    }

    public function test_a_first_party_public_app_on_this_device_gets_continue_in_this_apps_look(): void
    {
        $client = $this->makeClient('Desk', 'http://desk.test');
        $client->forceFill(['secret' => null, 'redirect_uris' => ['http://127.0.0.1/callback']])->save();

        $this->interactionPageFrom($this->signedIn()->get($this->authorizeUrl(['redirect_uri' => 'http://127.0.0.1:9000/callback'], $client)), 'consent')
            ->assertJsonPath('status', 200)
            ->assertJsonPath('client.name', 'Desk')
            ->assertJsonPath('continue', true)
            ->assertJsonPath('loopback', true);
    }

    public function test_only_the_answer_with_this_sessions_token_counts(): void
    {
        $client = $this->thirdParty();
        $handle = $this->handleFrom($this->signedIn()->get($this->authorizeUrl(client: $client)), 'consent');
        $this->checkingCsrfTokens();

        $this->answer('consent', $handle, ['decision' => 'allow'])->assertStatus(419);
        $this->answer('consent', $handle, ['decision' => 'allow'], ['X-CSRF-TOKEN' => 'not-this-sessions'])->assertStatus(419);
        $this->interactionPage('consent', $handle);
        $this->assertSame([], app(Consents::class)->remembered((string) $this->user->id, $client, null));

        $this->answer('consent', $handle, ['decision' => 'allow'], ['X-CSRF-TOKEN' => session()->token()])->assertOk();
    }

    public function test_neither_the_page_nor_its_answer_may_be_framed(): void
    {
        $url = $this->authorizeUrl(client: $this->thirdParty());
        $toThePage = $this->signedIn()->get($url);
        $handle = $this->handleFrom($toThePage, 'consent');

        foreach ([
            'the way to the page' => $toThePage,
            'the page' => $this->interactionPage('consent', $handle),
            'the answer' => $this->answer('consent', $handle, ['decision' => 'deny']),
        ] as $what => $response) {
            $this->assertSame('DENY', $response->headers->get('X-Frame-Options'), $what);
            $this->assertContains("frame-ancestors 'none'", $response->headers->all('Content-Security-Policy'), $what);
        }
    }

    /** As on the no-access page (NoAccessTest): a hold that starts while the page is open holds its answer too. */
    public function test_someone_held_for_a_new_password_can_not_answer_a_page_opened_before(): void
    {
        $client = $this->thirdParty();
        $handle = $this->handleFrom($this->signedIn()->get($this->authorizeUrl(client: $client)), 'consent');

        Keyring::requirePasswordChange($this->user, 'Asked for by a test.');

        $this->answer('consent', $handle, ['decision' => 'allow'])
            ->assertForbidden()
            ->assertJsonPath('status', 'change-password')
            ->assertJsonPath('redirect', '/settings/security');
        $this->interactionPage('consent', $handle);
    }

    private function thirdParty(): Client
    {
        $client = $this->makeClient('App T', 'http://t.test');
        app(Clients::class)->setFirstParty($client, false);

        return $client;
    }
}
