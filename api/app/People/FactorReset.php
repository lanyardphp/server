<?php

namespace App\People;

use App\Models\User;
use Illuminate\Contracts\Events\Dispatcher;
use Illuminate\Validation\ValidationException;
use Keyring\Changes\AuthenticatorChanges;
use Keyring\KeyringManager;
use Keyring\Models\Authenticator;
use Keyring\Support\PasswordRules;
use Lanyard\Admin\AdminRoles;
use Lanyard\Contracts\HostSessions;
use Lanyard\Events\PersonChanged;
use Lanyard\OAuth\Revocations;
use RuntimeException;

/**
 * A person's sign-in methods reset, for someone who lost their second
 * factor: every one but the password goes, through Keyring's own removal
 * (AuthenticatorChanges::forceRemoveAll()), so the recovery codes go with
 * them, their devices stop being trusted, each removal is in their
 * security log and emailed to them, and apps with a stream are sent
 * credential-change. Their next sign in, with the password, asks them to
 * add one: where lanyard.optional_second_factor makes one optional for
 * them, the reset forgets that they skipped one, so it's offered again.
 * The console's reset and php artisan factors:reset both come here.
 *
 * They're signed out everywhere and their tokens end first, as Keyring
 * asks: a session left could add a method while the others go, one at a
 * time. A session that signed in with one of them meanwhile could still
 * add one, so it goes round again until a round finds nothing left. Once a
 * counted second factor has gone, a password chosen beside it may be
 * shorter than one may be alone, so it has to change. The audit log has
 * the kinds removed and the reason.
 *
 * Given kinds, only those go, by the same rounds: after APP_KEY leaked,
 * authenticator apps and recovery codes, whose secrets it encrypted, from
 * everyone (php artisan factors:reset-everyone), while their passkeys and
 * security keys stay.
 *
 * @internal
 */
final readonly class FactorReset
{
    /** The kinds of method a password beside may be shorter for (passwords.min_with_mfa); an emailed code and recovery codes aren't. */
    private const array SECOND_FACTORS = ['totp', 'passkey', 'security-key'];

    /** Rounds before giving up on methods added as fast as they go. */
    private const int ROUNDS = 5;

    public function __construct(
        private HostSessions $sessions,
        private Revocations $revocations,
        private AuthenticatorChanges $changes,
        private KeyringManager $keyring,
        private Dispatcher $events,
    ) {}

    /**
     * @param  string|null  $actorId  who reset them: an admin's ID, or null for the shell
     * @param  list<string>  $kinds  only these kinds of method, or every one but the password when none
     * @return list<string> the kinds of method removed, by name
     *
     * @throws ValidationException for a reason that isn't one
     * @throws RuntimeException when methods were still being added after the last round
     */
    public function reset(User $user, ?string $actorId, string $reason, array $kinds = []): array
    {
        $reason = AdminRoles::reason($reason);
        $id = (string) $user->getKey();
        $removed = [];

        for ($round = 1; ; $round++) {
            $this->sessions->signOutEverywhere($id);
            $this->revocations->ofPerson($id);
            $gone = $kinds === []
                ? $this->changes->forceRemoveAll($user)
                : array_merge(...array_map(fn (string $kind) => $this->changes->forceRemoveFactor($user, $kind), $kinds));

            if ($gone === []) {
                break;
            }

            $removed = [...$removed, ...$gone];

            if ($round === self::ROUNDS) {
                throw new RuntimeException("Sign-in methods were still being added to person {$id} after resetting them ".self::ROUNDS.' times: someone with their password is signing in meanwhile.');
            }
        }

        $counted = array_filter($removed, fn (Authenticator $method) => $method->confirmed_at !== null && in_array($method->factor, self::SECOND_FACTORS, true));

        if ($counted !== [] && PasswordRules::min(withMfa: true) < PasswordRules::min()) {
            $this->keyring->requirePasswordChange($user, 'Their sign-in methods were reset.');
        }

        // Where a second factor is optional, one they skipped is offered
        // again, a skip made during the rounds included. In the database, as
        // a session signed in meanwhile wrote it, and leaving updated_at (the
        // updated_at claim) alone.
        User::query()->whereKey($user->getKey())->whereNotNull('second_factor_skipped_at')->toBase()->update(['second_factor_skipped_at' => null]);

        $kinds = array_values(array_unique(array_map(fn (Authenticator $method) => $method->factor, $removed)));
        sort($kinds);

        $this->events->dispatch(new PersonChanged(PersonChanged::FACTORS_RESET, $id, $actorId, ['factors' => $kinds], $reason));

        return $kinds;
    }
}
