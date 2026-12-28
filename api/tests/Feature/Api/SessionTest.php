<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Keyring\Enums\Assurance;
use Keyring\Facades\Keyring;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Tests\TestCase;

/**
 * What every page of the Nuxt app reads first: who is signed in, whether
 * their menu offers the admin console, the server's clock and the status a
 * change left. Guests get it too, and so does someone held for a second
 * factor or a new password, since the page that lets them out needs it.
 * Where a guest was going is kept for after signing in, when it's a path on
 * this site.
 */
class SessionTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_guest_gets_no_user_and_an_xsrf_cookie()
    {
        $this->getJson(route('session'))
            ->assertOk()
            ->assertJsonPath('user', null)
            ->assertJsonPath('name', config('app.name'))
            ->assertCookie('XSRF-TOKEN');
    }

    public function test_the_signed_in_person_is_their_name_email_and_whether_it_is_verified()
    {
        $user = User::factory()->withSecondFactor()->create(['name' => 'Ada Lovelace', 'email' => 'ada@example.test']);

        $this->actingAs($user)->withAssurance(Assurance::AAL2)
            ->getJson(route('session'))
            ->assertOk()
            ->assertJsonPath('user', ['name' => 'Ada Lovelace', 'email' => 'ada@example.test', 'emailVerified' => true, 'adminConsole' => false]);
    }

    /**
     * Anyone who may take an admin role, active or not: just in time, the
     * console sends someone with none active on to activate one.
     */
    public function test_the_menu_offers_the_admin_console_to_whoever_may_take_an_admin_role()
    {
        $user = User::factory()->withSecondFactor()->create();
        $roles = app(AdminRoles::class);
        $offered = fn () => $this->actingAs($user)->withAssurance(Assurance::AAL2)->getJson(route('session'))->assertOk()->json('user.adminConsole');

        $this->assertFalse($offered());

        $roles->grant((string) $user->id, Role::AccessAdmin, RoleScope::everything(), null);
        $this->assertTrue($offered());

        config(['lanyard.admin.standing_roles' => true]);
        $this->assertTrue($offered());
        config(['lanyard.admin.standing_roles' => false]);

        $roles->activate((string) $user->id, Role::AccessAdmin, RoleScope::everything(), 60, 'Tidying the groups');
        $this->assertTrue($offered());

        $roles->revoke((string) $user->id, Role::AccessAdmin, RoleScope::everything(), null);
        $this->assertFalse($offered());
    }

    public function test_it_carries_the_servers_clock_and_the_status_a_change_left_but_no_sign_in_alerts()
    {
        $this->travelTo('2026-12-19 10:30:00');

        $this->withSession(['status' => 'device-revoked', 'keyring.alerts' => ['new-device']])
            ->getJson(route('session'))
            ->assertJsonPath('now', now()->toJSON())
            ->assertJsonPath('status', 'device-revoked')
            ->assertJsonPath('statusMessage', Keyring::statusMessage('device-revoked'))
            ->assertJsonPath('replaceRecoveryCodes', false)
            ->assertJsonPath('demoLocation', null)
            ->assertJsonMissingPath('keyringAlerts');
    }

    public function test_someone_held_for_a_second_factor_still_gets_it()
    {
        $passwordOnly = User::factory()->create(['email' => 'held@example.test']);
        $this->actingAs($passwordOnly)->withAssurance(Assurance::AAL1);

        $this->getJson(route('dashboard'))->assertForbidden()->assertJsonPath('status', 'enroll-first');

        $this->getJson(route('session'))->assertOk()->assertJsonPath('user.email', 'held@example.test');
        $this->postJson(route('session.intended'), ['path' => '/agents'])->assertNoContent();
    }

    public function test_someone_held_for_a_new_password_still_gets_it()
    {
        $user = User::factory()->withSecondFactor()->create(['email' => 'held@example.test']);
        Keyring::requirePasswordChange($user, 'Asked for by a test.');
        $this->actingAs($user)->withAssurance(Assurance::AAL2);

        $this->getJson(route('dashboard'))->assertForbidden()->assertJsonPath('status', 'change-password');

        $this->getJson(route('session'))->assertOk()->assertJsonPath('user.email', 'held@example.test');
        $this->postJson(route('session.intended'), ['path' => '/agents'])->assertNoContent();
    }

    public function test_a_path_on_this_site_is_kept_for_after_signing_in()
    {
        $this->postJson(route('session.intended'), ['path' => '/admin/apps?filter=confidential'])->assertNoContent();

        $this->assertSame(url('/admin/apps?filter=confidential'), session('url.intended'));
    }

    /** A browser drops a tab or a newline, and reads a backslash as a slash. */
    public function test_anything_a_browser_would_take_to_another_site_is_refused()
    {
        foreach (['//evil.test', '/\\evil.test', "/\t/evil.test", "/\n/evil.test", 'https://evil.test/', 'evil.test', '/agents\\..\\evil'] as $path) {
            $this->postJson(route('session.intended'), ['path' => $path])->assertUnprocessable()->assertJsonValidationErrors('path');
        }

        $this->assertFalse(session()->has('url.intended'));
    }

    /**
     * Nothing under /api answers another origin: the Nuxt app is on this
     * one, and the session cookie must never meet Laravel's default of any
     * origin on api/*.
     */
    public function test_another_origin_gets_no_cors_answer()
    {
        $this->call('OPTIONS', '/api/session', server: [
            'HTTP_ORIGIN' => 'https://evil.test',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET',
        ])->assertHeaderMissing('Access-Control-Allow-Origin');

        $this->getJson(route('session'), ['Origin' => 'https://evil.test'])
            ->assertHeaderMissing('Access-Control-Allow-Origin');
    }
}
