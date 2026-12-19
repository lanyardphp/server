<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Testing\TestResponse;
use Keyring\Testing\InteractsWithKeyring;

abstract class TestCase extends BaseTestCase
{
    use InteractsWithKeyring;

    /**
     * The props of each of Keyring's pages the Nuxt app reads, by page, as
     * web/app/types/api.ts has them: Keyring's own and this app's beside them.
     */
    private const array KEYRING_PAGES = [
        'login' => ['canResetPassword', 'canRegister', 'status', 'email', 'app', 'registration' => ['open', 'invited', 'domains']],
        'register' => ['registration' => ['open', 'invited', 'domains']],
        'challenge' => ['purpose', 'factor', 'authenticator', 'challenge', 'alternatives', 'canTrustDevice', 'app'],
        'confirm' => ['purpose', 'factor', 'authenticator', 'challenge', 'alternatives', 'canTrustDevice', 'app'],
        'forgot-password' => ['status'],
        'reset-password' => ['token', 'email'],
        'verify-email' => ['status'],
        'email-verification' => ['email', 'url', 'expires', 'signature'],
        'email-change' => ['action', 'url', 'token'],
        'device-report' => ['device', 'url', 'expires', 'signature'],
    ];

    /** What /api/session answers, every key of it the Nuxt app reads. */
    private const array SESSION = ['user', 'name', 'now', 'status', 'statusMessage', 'replaceRecoveryCodes', 'demoLocation'];

    protected function setUp(): void
    {
        parent::setUp();

        // Don't call the breached-password API from tests.
        config(['keyring.passwords.uncompromised' => false]);

        // Pages render without a Vite build.
        $this->withoutVite();
    }

    /**
     * One of Keyring's pages as the Nuxt app loads it: JSON that's never
     * cached or sniffed (its props can hold an emailed link's token), with
     * the page's name and every prop the app reads.
     */
    protected function assertKeyringPage(TestResponse $response, string $page): TestResponse
    {
        return $response
            ->assertHeader('Content-Type', 'application/json')
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertJsonPath('page', $page)
            ->assertJsonStructure(['page', 'props' => self::KEYRING_PAGES[$page]]);
    }

    /** /api/session's answer, with every key the Nuxt app reads. */
    protected function assertSession(TestResponse $response): TestResponse
    {
        return $response->assertJsonStructure(self::SESSION);
    }
}
