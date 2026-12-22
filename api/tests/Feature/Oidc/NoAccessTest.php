<?php

namespace Tests\Feature\Oidc;

use Keyring\Facades\Keyring;
use Lanyard\Access\ClientAccess;
use Lanyard\Access\Models\AccessRequest;
use Lanyard\Models\AuthCode;

/**
 * Someone this IdP doesn't let use an app gets the Nuxt app's page for it
 * (config/lanyard.php, interactions.frontend), which asks for access or
 * goes back to the app as the answer says.
 */
class NoAccessTest extends OidcTestCase
{
    public function test_someone_without_access_gets_the_page_in_this_apps_look_with_the_way_back_to_the_app(): void
    {
        $client = $this->makeClient('App B', 'http://b.test', access: ClientAccess::Assigned);

        $handle = $this->handleFrom($this->signedIn()->get($this->authorizeUrl(client: $client)), 'no-access');

        $this->interactionPage('no-access', $handle)
            ->assertJsonPath('status', 403)
            ->assertJsonPath('client', ['name' => 'App B', 'host' => null])
            ->assertJsonPath('requestable', false)
            ->assertJsonPath('pending', false)
            ->assertJsonMissingPath('backUrl')
            ->assertDontSee('access_denied');
        $this->assertSame(0, AuthCode::query()->count());

        $this->answer('no-access', $handle, ['decision' => 'leave'])
            ->assertOk()
            ->assertJsonPath('redirect', 'http://b.test/callback?'.http_build_query([
                'error' => 'access_denied',
                'error_description' => 'The signed-in person may not use this app.',
                'state' => 'the-state',
                'iss' => 'https://idp.example',
            ]));
    }

    public function test_an_app_that_takes_requests_offers_the_form_in_this_apps_look_and_then_says_the_request_is_pending(): void
    {
        $client = $this->makeClient('App B', 'http://b.test', access: ClientAccess::Assigned, requestable: true);
        $url = $this->authorizeUrl(client: $client);
        $handle = $this->handleFrom($this->signedIn()->get($url), 'no-access');

        $this->interactionPage('no-access', $handle)
            ->assertJsonPath('status', 403)
            ->assertJsonPath('requestable', true)
            ->assertJsonPath('pending', false)
            ->assertJsonPath('client.name', 'App B')
            ->assertJsonMissingPath('requestUrl')
            ->assertJsonMissingPath('csrfToken')
            ->assertDontSee($client->id)
            ->assertDontSee('the-nonce');

        $back = $this->answer('no-access', $handle, ['reason' => 'I look after the books'])->assertOk()->json('redirect');

        $this->assertSame($this->queryOf($url), $this->queryOf($back));
        $this->assertSame([(string) $this->user->id, $client->id, 'I look after the books'], array_values(AccessRequest::query()->sole()->only('user_id', 'client_id', 'reason')));
        $this->interactionPageFrom($this->get($back), 'no-access')
            ->assertJsonPath('status', 403)
            ->assertJsonPath('pending', true)
            ->assertJsonPath('client.name', 'App B');
    }

    public function test_a_refused_reason_is_shown_by_its_field_with_what_was_typed(): void
    {
        $client = $this->makeClient('App B', 'http://b.test', access: ClientAccess::Assigned, requestable: true);
        $handle = $this->handleFrom($this->signedIn()->get($this->authorizeUrl(client: $client)), 'no-access');

        $this->answer('no-access', $handle, ['reason' => "Two\nlines"])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason' => 'A reason (reason) is text without control characters, such as a line break.']);

        $this->interactionPage('no-access', $handle)->assertJsonPath('pending', false);
        $this->assertSame(0, AccessRequest::query()->count());
    }

    public function test_only_the_form_with_this_sessions_token_asks(): void
    {
        $client = $this->makeClient('App B', 'http://b.test', access: ClientAccess::Assigned, requestable: true);
        $handle = $this->handleFrom($this->signedIn()->get($this->authorizeUrl(client: $client)), 'no-access');
        $this->checkingCsrfTokens();

        $this->answer('no-access', $handle)->assertStatus(419);
        $this->answer('no-access', $handle, [], ['X-CSRF-TOKEN' => 'not-this-sessions'])->assertStatus(419);
        $this->assertSame(0, AccessRequest::query()->count());

        $this->answer('no-access', $handle, [], ['X-CSRF-TOKEN' => session()->token()])->assertOk();
        $this->assertSame((string) $this->user->id, AccessRequest::query()->sole()->user_id);
    }

    /**
     * A hold that starts while the page is open (Keyring::requirePasswordChange()
     * from the console, say) keeps the person off it as off every other page:
     * no access request in their name, not even the way back. Only the
     * logout question's answer still gets through (LogoutTest).
     */
    public function test_someone_held_for_a_new_password_can_not_answer_a_page_opened_before(): void
    {
        $client = $this->makeClient('App B', 'http://b.test', access: ClientAccess::Assigned, requestable: true);
        $handle = $this->handleFrom($this->signedIn()->get($this->authorizeUrl(client: $client)), 'no-access');

        Keyring::requirePasswordChange($this->user, 'Asked for by a test.');

        $this->answer('no-access', $handle, ['reason' => 'While held'])
            ->assertForbidden()
            ->assertJsonPath('status', 'change-password')
            ->assertJsonPath('redirect', '/settings/security');
        $this->answer('no-access', $handle, ['decision' => 'leave'])->assertForbidden();
        $this->assertSame(0, AccessRequest::query()->count());
    }

    public function test_someone_left_without_a_second_factor_can_not_answer_a_page_opened_before(): void
    {
        $client = $this->makeClient('App B', 'http://b.test', access: ClientAccess::Assigned, requestable: true);
        $handle = $this->handleFrom($this->signedIn()->get($this->authorizeUrl(client: $client)), 'no-access');

        $this->totp->delete();

        $this->answer('no-access', $handle, ['reason' => 'While held'])
            ->assertForbidden()
            ->assertJsonPath('status', 'enroll-first')
            ->assertJsonPath('redirect', '/settings/security');
        $this->assertSame(0, AccessRequest::query()->count());
    }

    /** @return array<string, string> */
    private function queryOf(string $url): array
    {
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);

        /** @var array<string, string> $query */
        return $query;
    }
}
