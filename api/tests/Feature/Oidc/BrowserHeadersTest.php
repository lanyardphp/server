<?php

namespace Tests\Feature\Oidc;

use App\Support\LaravelPaths;
use Illuminate\Testing\TestResponse;
use Lanyard\Clients\Clients;

/**
 * Lanyard's browser pages keep the state, nonce and hints in their URLs to
 * this origin, are never sniffed and keep a popup's opener; its JSON answers
 * aren't sniffed either (OWASP ASVS 5.0 V3.4.4, V3.4.5). Its consent,
 * no-access, logout and error pages are the Nuxt app's, whose documents
 * carry the app's own policy.
 */
class BrowserHeadersTest extends OidcTestCase
{
    public function test_every_browser_page_of_lanyards_sends_the_headers()
    {
        $thirdParty = $this->makeClient('App T', 'http://t.test');
        app(Clients::class)->setFirstParty($thirdParty, false);

        $redirects = [
            'authorize, on to sign in' => fn () => $this->get($this->authorizeUrl(['login_hint' => 'alice@example.test'])),
            'authorize, back to the client' => fn () => $this->signedIn()->get($this->authorizeUrl()),
            'authorize, silent' => fn () => $this->get($this->authorizeUrl(['prompt' => 'none'])),
            'authorize, posted' => fn () => $this->post('/oauth/authorize', ['client_id' => $this->client->id, 'state' => 's']),
            'logout, posted' => fn () => $this->post('/oauth/logout', ['state' => 's']),
            'logout, confirmed' => fn () => $this->signedIn()->post(route('lanyard.logout.confirm'), ['_token' => session()->token()]),
            'consent, answered' => fn () => $this->signedIn()->post(route('lanyard.consent'), ['_token' => session()->token(), 'decision' => 'deny']),
            'authorize, to the consent page' => fn () => $this->signedIn()->get($this->authorizeUrl(client: $thirdParty)),
            'logout, to the question' => fn () => $this->signedIn()->get('/oauth/logout'),
            'logout, to the refusal' => fn () => $this->get('/oauth/logout?post_logout_redirect_uri=https://evil.test/'),
        ];
        $pages = [
            'the consent page' => fn () => $this->interactionPageFrom($this->signedIn()->get($this->authorizeUrl(client: $thirdParty)), 'consent'),
            'the logout question' => fn () => $this->interactionPageFrom($this->signedIn()->get('/oauth/logout'), 'logout'),
            'the logout refused' => fn () => $this->interactionPageFrom($this->get('/oauth/logout?post_logout_redirect_uri=https://evil.test/'), 'error'),
        ];

        // An unregistered redirect URI is answered as league's JSON error: no page, no window to keep.
        $refused = $this->assertIsolated($this->get($this->authorizeUrl(['redirect_uri' => 'https://evil.test/callback'])), 'authorize, refused here');
        $this->assertFalse($refused->headers->has('Cross-Origin-Opener-Policy'));

        foreach ($redirects as $what => $request) {
            $response = $this->assertIsolated($request(), $what);
            $this->assertTrue($response->isRedirection(), $what);
            $this->assertFalse($response->headers->has('Cross-Origin-Opener-Policy'), "{$what}: a popup sign in keeps its opener.");
        }

        foreach ($pages as $what => $request) {
            $response = $this->assertIsolated($request(), $what);
            $this->assertFalse($response->isRedirection(), $what);
            $this->assertFalse($response->headers->has('Cross-Origin-Opener-Policy'), "{$what}: a popup sign in keeps its opener.");
        }
    }

    /**
     * An SPA that signs in in a popup (oidc-client-ts signinPopup, MSAL
     * loginPopup) hears back through window.opener: COOP on the consent page
     * would move the popup to a new browsing context group and the sign in
     * would never finish.
     */
    public function test_the_consent_page_keeps_a_popups_opener()
    {
        $thirdParty = $this->makeClient('App T', 'http://t.test');
        app(Clients::class)->setFirstParty($thirdParty, false);

        $toThePage = $this->signedIn()->get($this->authorizeUrl(['prompt' => 'consent'], client: $thirdParty));
        $response = $this->interactionPageFrom($toThePage, 'consent');

        $this->assertStringContainsString('App T', (string) $response->getContent());
        $this->assertFalse($response->headers->has('Cross-Origin-Opener-Policy'));
        $this->assertFalse($toThePage->headers->has('Cross-Origin-Opener-Policy'), 'Nor on the way there.');
        $this->assertSame('DENY', $response->headers->get('X-Frame-Options'), 'Framing is still refused.');
        $this->assertIsolated($response, 'the consent page');
    }

    /** What the web group answers itself: the CSRF check's 419 and the refusal of another site's request. */
    public function test_what_the_web_group_answers_itself_has_the_headers_too()
    {
        foreach (['logout.confirm', 'consent', 'access-requests', 'agents.revoke'] as $route) {
            $response = $this->checkingCsrfTokens()->signedIn()->post(route("lanyard.{$route}"))->assertStatus(419);
            $this->assertIsolated($response, "{$route}, page expired");
            $this->assertSame('DENY', $response->headers->get('X-Frame-Options'), $route);
        }

        $response = $this->withHeaders(['Sec-Fetch-Site' => 'cross-site'])->post(route('lanyard.consent'))->assertForbidden();
        $this->assertIsolated($response, 'refused from another site');
        $this->assertSame('DENY', $response->headers->get('X-Frame-Options'));
    }

    public function test_the_starters_own_pages_are_never_sniffed()
    {
        $this->assertSame('nosniff', $this->getJson(route('session'))->assertOk()->headers->get('X-Content-Type-Options'));
    }

    public function test_lanyards_json_answers_are_never_sniffed()
    {
        $answers = [
            'discovery' => $this->get('/.well-known/openid-configuration'),
            'jwks' => $this->get('/oauth/jwks'),
            'token, refused' => $this->post('/oauth/token', ['grant_type' => 'client_credentials', 'client_id' => $this->client->id, 'client_secret' => 'wrong']),
            'userinfo, no token' => $this->get('/oauth/userinfo'),
            'introspect, refused' => $this->post('/oauth/introspect', ['token' => 'x']),
            'revoke, refused' => $this->post('/oauth/revoke', ['token' => 'x']),
            'directory, no token' => $this->getJson(route('lanyard.directory.users')),
        ];

        foreach ($answers as $what => $response) {
            $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'), $what);
        }
    }

    /**
     * The browser goes to the Nuxt app's page, which Laravel never serves
     * (docker/caddy/laravel-paths), so it gets the app's document and the
     * policy with the build's script hashes (web/scripts/csp.ts; the browser
     * suite's content-security-policy.spec.ts checks it on these pages).
     */
    public function test_lanyards_pages_are_the_nuxt_apps_documents_with_its_policy()
    {
        $paths = LaravelPaths::read(base_path('../docker/caddy/laravel-paths'));

        foreach (['consent', 'no-access', 'logout', 'error'] as $kind) {
            $this->assertFalse($paths->serves("/interaction/{$kind}", developing: true), "/interaction/{$kind} is the Nuxt app's.");
            $this->assertFalse(view()->exists("oidc.{$kind}"), "No view of Laravel's shows {$kind}.");
        }

        $this->interactionPageFrom($this->signedIn()->get('/oauth/logout'), 'logout');
        $this->assertSame('/interaction', config('lanyard.interactions.frontend'));
    }

    private function assertIsolated(TestResponse $response, string $page): TestResponse
    {
        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'), $page);
        $this->assertSame('same-origin', $response->headers->get('Referrer-Policy'), $page);

        return $response;
    }
}
