<?php

declare(strict_types=1);

namespace App\Providers;

use App\Actions\Keyring\CreateNewUser;
use App\Actions\Keyring\ResetUserPassword;
use App\Actions\Keyring\UpdateUserPassword;
use App\Actions\Keyring\ValidateEmailChange;
use App\Http\Middleware\RequireEnrollment;
use App\Http\Middleware\RequirePasswordChange;
use App\Notifications\Keyring as Notifications;
use App\Registration\WhoMayRegister;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\ServiceProvider;
use Keyring\Facades\Keyring;
use Keyring\Factors\EmailCode;
use Keyring\Factors\Password;
use Keyring\Factors\RecoveryCodes;
use Keyring\Factors\Totp;
use Keyring\Factors\WebAuthn;
use Keyring\Http\Middleware\RequireEnrollment as KeyringRequireEnrollment;
use Keyring\Http\Middleware\RequirePasswordChange as KeyringRequirePasswordChange;
use Keyring\Login\Requirement;
use Keyring\Notifications\CloneSuspected;
use Keyring\Notifications\SecurityNotice;
use Keyring\Risk\Signals\BreachedPassword;
use Keyring\Risk\Signals\ImpossibleTravel;
use Keyring\Risk\Signals\InactiveAccount;
use Keyring\Risk\Signals\NewCountry;
use Keyring\Risk\Signals\NewDevice;
use Keyring\Risk\Signals\RecentlyChangedRecovery;
use Keyring\Risk\Signals\RepeatedFactorFailures;
use Keyring\Risk\Signals\SessionFingerprintChanged;
use Keyring\Risk\Signals\SuccessAfterFailures;
use Keyring\Support\Url;
use Lanyard\Authorization\AuthenticationRequests;

class KeyringServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Every way people can sign in to the demo.
        Keyring::factors([
            Password::class,
            WebAuthn::passkeys(),
            $this->securityKeys(),
            // A code only works during its own 30 seconds, which is what
            // OWASP ASVS 6.5.5 asks. Keyring's default also takes the code
            // before and the one after, for a phone whose clock is off.
            fn (Application $app) => $app->make(Totp::class, ['window' => 0]),
            // An emailed code is a step at sign in, not a second factor:
            // whoever reads the inbox can reset the password too. A password
            // and a code is still AAL1, and doesn't count as having a second
            // factor. Keyring makes apps opt in, and the demo shows it.
            EmailCode::asExtraStep(),
            RecoveryCodes::class,
        ]);

        // Two factors once someone has set one up, and a passkey or security
        // key whenever they have one.
        Keyring::require(Requirement::aal2()->ifEnrolled()->noDowngrade());

        // Someone offboarded in the console can't sign in, and a session they
        // still have ends at its next request.
        Keyring::allowSignInWhen(fn (Model $user) => $user->getAttribute('disabled_at') === null);

        // Everyone needs a second factor: until they've set one up, every page
        // sends them to the "enrollment_url" in config/keyring.php. Where
        // lanyard.optional_second_factor makes one optional, only whoever may
        // take an admin role does: the rest are offered one there and may
        // skip it (App\Http\Middleware\RequireEnrollment).
        $this->app->make(Kernel::class)->appendMiddlewareToGroup('web', 'keyring.enrolled');

        // That hold and a new password's let a client's logout question be
        // answered, and only that question (app/Http/Middleware).
        $this->app->bind(KeyringRequireEnrollment::class, RequireEnrollment::class);
        $this->app->bind(KeyringRequirePasswordChange::class, RequirePasswordChange::class);

        // The account changes are this app's code, in app/Actions/Keyring.
        Keyring::createUsersUsing(CreateNewUser::class);
        Keyring::resetUserPasswordsUsing(ResetUserPassword::class);
        Keyring::updateUserPasswordsUsing(UpdateUserPassword::class);
        Keyring::validateEmailChangesUsing(ValidateEmailChange::class);

        // Keyring sends its own security notices. This app only gives them
        // its look: every one is built from one Maizzle template,
        // resources/emails/keyring/notice.vue, with a tone, icon and
        // details per notice from NoticeMail.
        SecurityNotice::toMailUsing(Notifications\NoticeMail::build(...));

        // Laravel's own verification and password reset emails, which
        // Keyring sends during registration and resets, in the same look.
        VerifyEmail::toMailUsing(Notifications\LaravelMail::verifyEmail(...));
        ResetPassword::toMailUsing(Notifications\LaravelMail::resetPassword(...));

        // The five emails a flow needs each have a shape of their own, so
        // they're this app's classes, in app/Notifications/Keyring, with a
        // template each. The suspected clone is the one notice Keyring
        // leaves off until it's asked for. The demo sends it.
        Keyring::notifications([
            'verification_code' => Notifications\VerificationCode::class,
            'confirm_email_change' => Notifications\ConfirmEmailChange::class,
            'email_change_notice' => Notifications\EmailChangeNotice::class,
            'email_address_in_use' => Notifications\EmailAddressInUse::class,
            'already_registered' => Notifications\AlreadyRegistered::class,
            'clone_suspected' => CloneSuspected::class,
        ]);

        // What makes a sign in or a session look wrong. Keyring's own
        // response does the rest: a second factor at 30 (medium), an email
        // to the owner from 60 (high), and a refused sign in at 90
        // (critical). A sign in after a long quiet period, or after several
        // failed attempts, emails the owner whatever it scores.
        //
        // The scores add up, so they're picked so that a stranger can't get
        // the real owner refused. The most the owner's own sign in can score
        // is a new device (15) in a new country (30) after 90 quiet days
        // (30), which is 75. The address changing this week (25) can't come
        // on top of the quiet days, since changing it takes a signed-in
        // session. Anyone who knows the email address can then add failed
        // attempts, so SuccessAfterFailures is cut from 30 to 10: 85, short
        // of 90. At 30 it would take that sign in to 105, and be refused.
        // RepeatedFactorFailures takes the password to raise, so it isn't
        // a stranger's to add, though the owner's own mistyped codes can
        // add it (and SuccessAfterFailures) to their next sign in. tests/Feature/RiskSignalsTest.php checks the
        // sums: check them again when changing a score or adding a signal.
        Keyring::risk()->signals([
            NewDevice::class,
            RepeatedFactorFailures::class,
            SessionFingerprintChanged::class,
            InactiveAccount::class,
            // Every enrolled user is asked for a second factor at every
            // sign in here anyway, so the score this gives up only mattered
            // for asking. The owner is still emailed about the failures.
            $this->app->make(SuccessAfterFailures::class, ['score' => 10]),
            // Email changes are on, and an address that changed this week
            // shouldn't be trusted on its own.
            RecentlyChangedRecovery::class,
            // These two stay quiet until there's a locator (KEYRING_LOCATOR,
            // see config/keyring.php), so they're always on. A new country
            // and impossible travel together add up to 90, which refuses
            // the sign in: on the demo locator, sign in from London and then
            // from Tokyo to see it.
            NewCountry::class,
            ImpossibleTravel::class,
            // Every password sign in asks Have I Been Pwned, so it's only on
            // with BREACHED_PASSWORD_CHECK=true, not with Keyring's default
            // (null), which only checks new passwords in production. A
            // password it finds holds the user on the security page until
            // they choose another, whatever it scores, so it scores nothing:
            // at Keyring's 40 it would take the owner's 75 past 90 on its
            // own once a stranger added failed attempts.
            ...config('keyring.passwords.uncompromised') === true ? [BreachedPassword::class] : [],
        ]);
        // Keyring builds it at the first sign in, so it asks whichever
        // UncompromisedVerifier is bound by then.
        $this->app->when(BreachedPassword::class)->needs('$score')->give(fn () => 0);

        // Signing in or confirming for an authorize request names its app:
        // an operator's by its name, an agent known by its metadata document
        // by that document's host, as the consent page does (the name in a
        // document is the agent's own say).
        $app = function (): ?string {
            $client = app(AuthenticationRequests::class)->clientFor(request());

            return $client === null ? null : ($client->metadataDocumentHost() ?? $client->name);
        };

        // Confirming for the admin console says so: the page it comes back to
        // is one of the console's (/admin), or one of its data URLs
        // (/api/admin) when that was loaded as a page.
        $for = fn (): ?string => preg_match('~^/(api/)?admin(/|$)~', (string) parse_url((string) Url::intended(request()), PHP_URL_PATH)) === 1 ? 'console' : null;
        Keyring::page('challenge', fn (array $props) => $this->page('challenge', [...$props, 'app' => $app()]));
        Keyring::page('confirm', fn (array $props) => $this->page('confirm', [...$props, 'app' => $app(), 'for' => $for()]));

        // Signing in for an authorize request with a login_hint starts with
        // that email address filled in (OIDC Core 3.1.2.1). The page says
        // how to get an account: by invitation only, unless anyone or an
        // allowed domain may register.
        Keyring::page('login', fn (array $props) => $this->page('login', [
            ...$props,
            'email' => app(AuthenticationRequests::class)->loginHintFor(request()),
            'app' => $app(),
            'registration' => app(WhoMayRegister::class)->forPage(request()),
        ]));

        // Registering takes an invitation unless config/registration.php says
        // otherwise (CreateNewUser checks it), so the page says what it
        // takes instead of showing a form that can't work.
        Keyring::page('register', fn (array $props) => $this->page('register', [
            ...$props,
            'registration' => app(WhoMayRegister::class)->forPage(request()),
        ]));

        // A dead session or a detour (a second factor or a new password
        // needed first) on an authorize request carries on there through
        // Keyring's own settings, which lanyard/keyring fills in: see its
        // README, "Configuration"
        // (https://github.com/lanyardphp/lanyard/blob/main/packages/keyring/README.md).
    }

    /**
     * One of Keyring's pages with this app's props added, for the Nuxt app,
     * in Keyring's own shape, which its useChallenge() loads. Like Keyring's
     * other pages with "pages" off, it answers nothing but JSON.
     *
     * @param  array<string, mixed>  $props
     */
    protected function page(string $name, array $props): JsonResponse
    {
        abort_unless(request()->expectsJson(), 404);

        return new JsonResponse(['page' => $name, 'props' => $props]);
    }

    /**
     * Any security key, as the demo ships. With SECURITY_KEY_ATTESTATION set,
     * only keys whose maker vouches for them, and with SECURITY_KEY_MODELS
     * only those models (see config/security_keys.php). Passkeys are left
     * alone: the ones that sync have no attestation worth checking.
     */
    protected function securityKeys(): WebAuthn
    {
        $keys = WebAuthn::securityKeys();

        if (! config('security_keys.attestation')) {
            return $keys;
        }

        $models = config('security_keys.models');

        return $models === []
            ? $keys->requireAttestation()
            : $keys->requireAttestation()->allowOnly($models);
    }
}
