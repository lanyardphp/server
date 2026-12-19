<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use App\Notifications\Keyring\ConfirmEmailChange;
use App\Notifications\Keyring\EmailChangeNotice;
use DateTimeInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Keyring\Enums\Assurance;
use Keyring\Models\Authenticator;
use Keyring\Testing\VirtualAuthenticator;
use Tests\TestCase;

class ProfileUpdateTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_page_is_displayed()
    {
        $user = User::factory()->withSecondFactor()->create();

        $this->assertAppPage($this->actingAs($user)->getJson(route('profile.edit')), 'profile.edit');
    }

    public function test_the_name_can_be_updated_but_not_the_email()
    {
        $user = User::factory()->withSecondFactor()->create(['email' => 'test@example.com']);

        $this->actingAs($user)
            ->patchJson(route('profile.update'), ['name' => 'Test User', 'email' => 'other@example.com'])
            ->assertSessionHasNoErrors()
            ->assertOk()
            ->assertJsonPath('message', __('Profile updated.'));

        $user->refresh();

        $this->assertSame('Test User', $user->name);
        $this->assertSame('test@example.com', $user->email);
    }

    public function test_changing_the_email_sends_a_confirmation_to_the_new_address()
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'test@example.com']);

        $this->actingAs($user)->withAssurance(Assurance::AAL1)
            ->post(route('keyring.email.store'), ['email' => 'new@example.com'])
            ->assertSessionHas('status', 'email-change-requested');

        Notification::assertSentOnDemand(ConfirmEmailChange::class, fn ($notification, $channels, $notifiable) => $notifiable->routes['mail'] === 'new@example.com');
        $this->assertSame('test@example.com', $user->refresh()->email);
    }

    /**
     * Whoever holds a session may have the codes an authenticator app shows,
     * so even one the account has had for a month isn't proof enough: the
     * old address has to confirm as well. Only an established key that signs
     * the change spares it (Keyring's UPGRADE.md, from 0.8.1 to 0.8.2: "Email
     * changes always need the current address unless signed by an
     * established key").
     */
    public function test_an_established_authenticator_app_no_longer_skips_the_old_address_confirmation()
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'test@example.com']);
        $totp = Authenticator::factory()->totp()->for($user, 'authenticatable')->create(['created_at' => now()->subMonth()]);

        $this->actingAs($user)->verifiedWith($totp)
            ->post(route('keyring.email.store'), ['email' => 'new@example.com'])
            ->assertSessionHas('status', 'email-change-requested');

        Notification::assertSentOnDemand(EmailChangeNotice::class, fn (EmailChangeNotice $notice, $channels, $notifiable) => $notifiable->routes['mail'] === 'test@example.com' && $notice->confirmUrl !== null);
    }

    /**
     * A passkey the account has had for longer than a week
     * (authenticator_changes.established_after), and since before this
     * session signed in, signs the change itself, so the old address only
     * gets the link to undo it.
     */
    public function test_an_established_passkey_that_signs_the_change_skips_the_old_address_confirmation()
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'test@example.com']);
        $key = new VirtualAuthenticator(origin: config('app.url'));

        $this->travelTo(now()->subMonth());
        $options = $this->actingAs($user)->withAssurance(Assurance::AAL1)
            ->postJson(route('keyring.authenticators.store', 'passkey'), ['password' => 'password'])
            ->assertOk()
            ->json('enrollment.options');
        $this->postJson(route('keyring.authenticators.confirm', 'passkey'), ['credential' => $key->register($options)])->assertOk();
        $this->travelBack();

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->actingAs($user)->verifiedWith($user->authenticators()->where('factor', 'passkey')->sole());

        $challenge = $this->postJson(route('keyring.authenticators.proof-options', 'passkey'), ['action' => 'email', 'target' => 'new@example.com'])
            ->assertOk()
            ->json('options');

        $this->postJson(route('keyring.email.store'), ['email' => 'new@example.com', 'proof' => ['factor' => 'passkey', 'credential' => $key->assert($challenge)]])
            ->assertOk()
            ->assertJsonPath('status', 'email-change-requested');

        Notification::assertSentOnDemand(EmailChangeNotice::class, fn (EmailChangeNotice $notice, $channels, $notifiable) => $notifiable->routes['mail'] === 'test@example.com' && $notice->confirmUrl === null);
    }

    /**
     * A newer one could have been added by whoever got in, so the old address
     * has to confirm as well.
     */
    public function test_a_new_second_factor_still_needs_the_old_address_to_confirm()
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'test@example.com']);
        $totp = Authenticator::factory()->totp()->for($user, 'authenticatable')->create(['created_at' => now()->subDay()]);

        $this->actingAs($user)->verifiedWith($totp)
            ->post(route('keyring.email.store'), ['email' => 'new@example.com'])
            ->assertSessionHas('status', 'email-change-requested');

        Notification::assertSentOnDemand(EmailChangeNotice::class, fn (EmailChangeNotice $notice, $channels, $notifiable) => $notifiable->routes['mail'] === 'test@example.com' && $notice->confirmUrl !== null);
    }

    /**
     * Having an established passkey isn't enough: it has to sign the change.
     */
    public function test_an_established_passkey_that_doesnt_sign_the_change_still_needs_the_old_address()
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'test@example.com']);
        $passkey = Authenticator::factory()->passkey()->established()->for($user, 'authenticatable')->create();

        $this->actingAs($user)->verifiedWith($passkey)
            ->postJson(route('keyring.email.store'), ['email' => 'new@example.com'])
            ->assertOk()
            ->assertJsonPath('status', 'email-change-requested');

        Notification::assertSentOnDemand(EmailChangeNotice::class, fn (EmailChangeNotice $notice, $channels, $notifiable) => $notifiable->routes['mail'] === 'test@example.com' && $notice->confirmUrl !== null);
    }

    /**
     * A key's answer only counts for the address it was asked to sign, so a
     * proof for one address, sent with another, asks for nothing at all.
     */
    public function test_a_proof_signed_for_another_address_is_refused()
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $key = $this->signedInWithPasskeyAddedAt($user, now()->subMonth());
        Notification::fake();

        $challenge = $this->postJson(route('keyring.authenticators.proof-options', 'passkey'), ['action' => 'email', 'target' => 'other@example.com'])
            ->assertOk()
            ->json('options');

        $this->postJson(route('keyring.email.store'), ['email' => 'new@example.com', 'proof' => ['factor' => 'passkey', 'credential' => $key->assert($challenge)]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('proof');

        Notification::assertNothingSent();
    }

    /**
     * A passkey added in the last week (authenticator_changes.established_after)
     * could be one whoever got in added, so it can't stand in for the old
     * address: it gets no challenge, and its answer to any other is refused.
     */
    public function test_a_passkey_that_isnt_established_cant_sign_the_change()
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $key = $this->signedInWithPasskeyAddedAt($user, now()->subDays(2));
        Notification::fake();

        $this->postJson(route('keyring.authenticators.proof-options', 'passkey'), ['action' => 'email', 'target' => 'new@example.com'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('proof');

        $unasked = [
            'challenge' => rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='),
            'rpId' => parse_url(config('app.url'), PHP_URL_HOST),
        ];

        $this->postJson(route('keyring.email.store'), ['email' => 'new@example.com', 'proof' => ['factor' => 'passkey', 'credential' => $key->assert($unasked)]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('proof');

        Notification::assertNothingSent();
    }

    public function test_the_profile_page_offers_an_established_passkey_to_sign_an_email_change()
    {
        $user = User::factory()->create();
        $passkey = Authenticator::factory()->passkey()->established()->for($user, 'authenticatable')->create();

        $this->actingAs($user)->verifiedWith($passkey)
            ->getJson(route('profile.edit'))
            ->assertOk()
            ->assertJsonPath('emailChangeKeys', ['passkey']);
    }

    public function test_the_profile_page_offers_no_new_key_and_no_authenticator_app_to_sign_an_email_change()
    {
        $user = User::factory()->create();
        $totp = Authenticator::factory()->totp()->established()->for($user, 'authenticatable')->create();
        Authenticator::factory()->securityKey()->for($user, 'authenticatable')->create(['created_at' => now()->subDays(2)]);

        $this->actingAs($user)->verifiedWith($totp)
            ->getJson(route('profile.edit'))
            ->assertOk()
            ->assertJsonPath('emailChangeKeys', []);
    }

    public function test_the_two_factor_demo_account_is_seeded_with_an_established_second_factor()
    {
        Notification::fake();
        $this->seed();

        $user = User::query()->where('email', '2fa@keyring.test')->sole();
        $totp = $user->authenticators()->where('factor', 'totp')->sole();

        $this->actingAs($user)->verifiedWith($totp)
            ->post(route('keyring.email.store'), ['email' => 'new@example.com'])
            ->assertSessionHas('status', 'email-change-requested');

        // Its app doesn't spare the old address (Keyring 0.8.2, as above).
        Notification::assertSentOnDemand(EmailChangeNotice::class, fn (EmailChangeNotice $notice) => $notice->confirmUrl !== null);

        // Established, so adding another method takes no password, which an
        // app added today would.
        $this->postJson(route('keyring.authenticators.store', 'passkey'))
            ->assertOk()
            ->assertJsonMissingValidationErrors('password');
    }

    public function test_deleting_the_account_needs_a_recent_verification()
    {
        $user = User::factory()->withSecondFactor()->create();

        $this->actingAs($user)->freshAt(now()->subHour())
            ->delete(route('profile.destroy'))
            ->assertRedirect(route('keyring.confirm.challenge'));

        $this->assertNotNull($user->fresh());
    }

    public function test_user_can_delete_their_account()
    {
        $user = User::factory()->create();
        Authenticator::factory()->totp()->for($user, 'authenticatable')->create();

        $this->actingAs($user)->withAssurance(Assurance::AAL2)
            ->deleteJson(route('profile.destroy'))
            ->assertNoContent();

        $this->assertGuest();
        $this->assertNull($user->fresh());
        $this->assertSame(0, Authenticator::count());
    }

    /**
     * The browser key for a passkey the user added through Keyring at that
     * time, then signed in with now, in a session of its own.
     */
    private function signedInWithPasskeyAddedAt(User $user, DateTimeInterface $addedAt): VirtualAuthenticator
    {
        $key = new VirtualAuthenticator(origin: config('app.url'));

        $this->travelTo($addedAt);
        $options = $this->actingAs($user)->withAssurance(Assurance::AAL1)
            ->postJson(route('keyring.authenticators.store', 'passkey'), ['password' => 'password'])
            ->assertOk()
            ->json('enrollment.options');
        $this->postJson(route('keyring.authenticators.confirm', 'passkey'), ['credential' => $key->register($options)])->assertOk();
        $this->travelBack();

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->actingAs($user)->verifiedWith($user->authenticators()->where('factor', 'passkey')->sole());

        return $key;
    }
}
