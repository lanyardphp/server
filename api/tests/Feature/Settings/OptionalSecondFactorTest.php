<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use App\People\FactorReset;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Keyring\Enums\Assurance;
use Keyring\Models\Authenticator;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Tests\TestCase;

/**
 * lanyard.optional_second_factor: everyone is still offered a second factor
 * where the hold sends them, but only whoever may take an admin role has to
 * add one. Off, as by default, everyone does (DashboardTest).
 */
class OptionalSecondFactorTest extends TestCase
{
    use RefreshDatabase;

    public function test_by_default_everyone_needs_one_and_there_is_nothing_to_skip()
    {
        $user = User::factory()->create();
        $this->actingAs($user)->withAssurance(Assurance::AAL1);

        $this->getJson(route('dashboard'))->assertForbidden()->assertJsonPath('status', 'enroll-first');
        $this->assertAppPage($this->getJson(route('security.edit')), 'security.edit')->assertJsonPath('secondFactor', 'required');
        $this->postJson(route('security.skip-second-factor'))->assertNotFound();

        $this->assertNull($user->fresh()->second_factor_skipped_at);
    }

    public function test_where_optional_someone_without_one_is_offered_one_and_may_skip_it()
    {
        config(['lanyard.optional_second_factor' => true]);
        $user = User::factory()->create();
        $this->actingAs($user)->withAssurance(Assurance::AAL1);

        // Until they choose, the hold is where they're offered one.
        $this->get(route('dashboard'))->assertRedirect('/settings/security')->assertSessionHas('status', 'enroll-first');
        $this->assertAppPage($this->getJson(route('security.edit')), 'security.edit')
            ->assertJsonPath('hasSecondFactor', false)
            ->assertJsonPath('secondFactor', 'offered');

        $this->postJson(route('security.skip-second-factor'))
            ->assertOk()
            ->assertJsonPath('status', 'second-factor-skipped')
            ->assertJsonMissingPath('continue');

        $this->assertNotNull($user->fresh()->second_factor_skipped_at);
        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard');
        $this->assertAppPage($this->getJson(route('security.edit')), 'security.edit')->assertJsonPath('secondFactor', 'skipped');
    }

    /** The app's own page that sent them is the app's to carry on to (takeCarryOn()): Keyring keeps only navigations. */
    public function test_skipping_hands_back_the_page_keyring_sent_them_from()
    {
        config(['lanyard.optional_second_factor' => true]);
        $this->actingAs(User::factory()->create())->withAssurance(Assurance::AAL1);

        $this->get(route('dashboard'), ['Sec-Fetch-Mode' => 'navigate', 'Sec-Fetch-Dest' => 'document'])->assertRedirect('/settings/security');

        $this->postJson(route('security.skip-second-factor'))->assertOk()->assertJsonPath('continue', route('dashboard'));
        $this->postJson(route('security.skip-second-factor'))->assertOk()->assertJsonMissingPath('continue');
    }

    /** It changes how they sign in from then on, so it asks what such a change does. */
    public function test_skipping_takes_a_recent_verification()
    {
        config(['lanyard.optional_second_factor' => true]);
        $user = User::factory()->create();

        $this->actingAs($user)->freshAt(now()->subHour())
            ->postJson(route('security.skip-second-factor'))
            ->assertStatus(423);

        $this->assertNull($user->fresh()->second_factor_skipped_at);
    }

    public function test_switched_off_everyone_without_one_is_held_again_and_switched_back_on_a_skip_stands()
    {
        config(['lanyard.optional_second_factor' => true]);
        $this->actingAs(User::factory()->create())->withAssurance(Assurance::AAL1);
        $this->postJson(route('security.skip-second-factor'))->assertOk();

        config(['lanyard.optional_second_factor' => false]);

        $this->getJson(route('dashboard'))->assertForbidden()->assertJsonPath('status', 'enroll-first');
        $this->assertSame('required', $this->getJson(route('security.edit'))->json('secondFactor'));

        config(['lanyard.optional_second_factor' => true]);

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard');
    }

    /** Someone who lost the second factor they added after skipping one is offered one again, as a reset says. */
    public function test_resetting_their_sign_in_methods_offers_one_again()
    {
        config(['lanyard.optional_second_factor' => true]);
        $skipped = User::factory()->create(['second_factor_skipped_at' => now()]);
        $passwordOnly = User::factory()->create(['second_factor_skipped_at' => now()]);
        Authenticator::factory()->totp()->for($skipped, 'authenticatable')->create();

        app(FactorReset::class)->reset($skipped, null, 'Lost their phone.');
        app(FactorReset::class)->reset($passwordOnly, null, 'Asked for it.');

        // Once they've chosen a new password, as the reset also asks, the hold offers one again.
        $this->assertNull($skipped->fresh()->second_factor_skipped_at);
        $this->assertSame('offered', $this->actingAs($skipped->fresh())->withAssurance(Assurance::AAL1)->getJson(route('security.edit'))->json('secondFactor'));
        // Nothing of theirs went, so their choice stands.
        $this->assertNotNull($passwordOnly->fresh()->second_factor_skipped_at);
    }

    public function test_anyone_who_may_take_an_admin_role_needs_one_even_after_skipping()
    {
        config(['lanyard.optional_second_factor' => true]);
        $user = User::factory()->create();
        $this->actingAs($user)->withAssurance(Assurance::AAL1);
        $this->postJson(route('security.skip-second-factor'))->assertOk();

        // Eligible only, just in time: no role is active, and the hold is back.
        app(AdminRoles::class)->grant((string) $user->id, Role::AccessAdmin, RoleScope::everything(), null);

        $this->getJson(route('dashboard'))->assertForbidden()->assertJsonPath('status', 'enroll-first');
        $this->getJson(route('admin.context'))->assertForbidden()->assertJsonPath('status', 'enroll-first');
        $this->assertAppPage($this->getJson(route('security.edit')), 'security.edit')->assertJsonPath('secondFactor', 'admin');
        $this->postJson(route('security.skip-second-factor'))
            ->assertForbidden()
            ->assertJsonPath('message', 'Anyone who may take an admin role needs a second factor.');

        // Once nothing is granted, their choice stands again.
        app(AdminRoles::class)->revoke((string) $user->id, Role::AccessAdmin, RoleScope::everything(), null);

        $this->assertAppPage($this->getJson(route('dashboard')), 'dashboard');
    }

    /** The console asks for a second factor of its own (keyring:aal2), whatever the hold does. */
    public function test_the_console_still_asks_for_a_second_factor()
    {
        config(['lanyard.optional_second_factor' => true]);
        $user = User::factory()->withSecondFactor()->create();
        app(AdminRoles::class)->grant((string) $user->id, Role::Owner, RoleScope::everything(), null);

        $this->actingAs($user)->withAssurance(Assurance::AAL1)->get(route('admin.context'))
            ->assertRedirect(route('keyring.confirm.challenge'));
    }

    public function test_someone_who_added_one_is_still_asked_for_it_at_sign_in()
    {
        config(['lanyard.optional_second_factor' => true]);
        $user = User::factory()->create(['second_factor_skipped_at' => now()]);
        Authenticator::factory()->totp()->for($user, 'authenticatable')->create();

        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])
            ->assertRedirect(route('keyring.login.challenge', absolute: false));

        $this->assertGuest();
    }

    /** Skipping lets them past the hold alone: a route that names a level of its own still asks it. */
    public function test_a_route_that_names_a_level_of_its_own_still_asks_it()
    {
        config(['lanyard.optional_second_factor' => true]);
        Route::middleware(['web', 'keyring.enrolled:aal3'])->get('/needs-aal3', fn () => 'in');
        $this->actingAs(User::factory()->create(['second_factor_skipped_at' => now()]))->withAssurance(Assurance::AAL1);

        $this->getJson(route('dashboard'))->assertOk();
        $this->getJson('/needs-aal3')->assertForbidden()->assertJsonPath('status', 'enroll-first');
    }
}
