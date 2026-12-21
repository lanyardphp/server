<?php

namespace Tests\Feature;

use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    public function test_returns_a_successful_response()
    {
        $this->assertAppPage($this->getJson(route('home')), 'home');
    }

    /**
     * The front page introduces the two seeded accounts, with the
     * authenticator app secret as a QR code too.
     */
    public function test_the_welcome_page_has_the_demo_accounts()
    {
        $this->assertAppPage($this->getJson(route('home')), 'home')
            ->assertJsonPath('demoAccounts.password', 'password')
            ->assertJsonPath('demoAccounts.totpSecret', DatabaseSeeder::TOTP_SECRET)
            ->assertJsonPath('demoAccounts.recoveryCode', DatabaseSeeder::RECOVERY_CODES[0])
            ->assertJsonPath('demoAccounts.totpQr', fn (string $svg) => str_starts_with($svg, '<svg'))
            ->assertJsonStructure(['demoAccounts' => ['password', 'totpSecret', 'recoveryCode', 'totpQr']]);
    }
}
