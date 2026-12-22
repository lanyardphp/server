import type { ActivityRow } from '~/types/api';

/** An entry of Keyring's security log in words: what happened, and anything more it has to say. */
export type Described = { title: string; detail?: string | null };

/** The words that change when an admin reads someone else's log. */
export type Whose = { your: string; you: string; they: string };

export const YOURS: Whose = { your: 'your', you: 'you', they: 'you' };
export const THEIRS: Whose = { your: 'their', you: 'them', they: 'they' };

// Why Keyring ended a session on its own (session_ended).
const endedBecause: Record<string, string> = {
    revoked: 'It was signed out from somewhere else.',
    expired: 'It reached its time limit.',
    idle: 'It went unused for too long.',
    other_user: 'Another account signed in on that browser.',
    reused: 'Its cookie turned up in two browsers.',
    risk: 'Something about it looked wrong.',
    not_allowed: 'The account isn’t allowed in.',
};

// Why an emailed link was refused (link_refused).
const linkRefusedBecause: Record<string, string> = {
    token: 'It wasn’t a link we sent.',
    ended: 'What it was for is already over.',
    unknown: 'There’s nothing it could be for.',
    signature: 'It had been changed.',
    expired: 'It had run out.',
};

// What an access_refused entry was about: something that isn't this
// account's (or doesn't exist), or another account's verification link.
const refusedAccess: Record<string, string> = {
    authenticator: 'Asked for a sign-in method that isn’t this account’s',
    device: 'Asked for a device that isn’t this account’s',
    session: 'Asked for a session that isn’t this account’s',
    email_verification:
        'Opened an email verification link meant for another account',
};

// What a risk response did (risk_*). The reasons say what was found.
const riskDid = (whose: Whose): Record<string, string> => ({
    risk_step_up: 'asked for another step',
    risk_reauthenticate: 'signed the session out',
    risk_denied: 'refused the sign in',
    risk_locked: 'paused signing in',
    risk_revoked_sessions: 'signed out every session',
    risk_password_change: 'asked for a new password',
    risk_notified: `sent ${whose.you} an email`,
});

/**
 * Every entry type Keyring writes about a user, in words. "Entry Types" in
 * Keyring's docs lists them, with what each one's meta holds.
 */
export function describe(event: ActivityRow, whose: Whose = YOURS): Described {
    const { meta } = event;
    const factor = event.factor ? factorName(event.factor) : null;
    const used = meta.factors?.length
        ? `With ${whose.your} ${factorList(meta.factors)}.`
        : null;

    const risk = riskDid(whose)[event.type];

    if (risk !== undefined) {
        return {
            title: `Something looked unusual, so Keyring ${risk}`,
            detail: meta.reasons?.join(' '),
        };
    }

    const described: Record<string, () => Described> = {
        signed_in: () => ({ title: 'Signed in', detail: used }),
        confirmed: () => ({
            title: `Confirmed it was ${whose.you}`,
            detail: used,
        }),
        session_resumed: () => ({
            title: 'Signed back in with “Remember me”',
            detail: 'Nothing was asked for, so the session starts with nothing proved.',
        }),
        signed_out: () => ({ title: 'Signed out' }),
        new_device: () => ({ title: 'Signed in from a new device' }),
        factor_failed: () => ({
            title: factor ? `Wrong ${factor}` : 'A sign in failed',
        }),
        second_factor_failed: () => ({
            title: `Right password, wrong ${factor ?? 'second step'}`,
            detail: 'Someone who knows the password tried to sign in.',
        }),
        locked_out: () => ({
            title: 'Too many attempts, so signing in was paused',
        }),
        rate_limited: () => ({
            title: 'Too many requests, so they were paused',
        }),
        account_locked: () => ({
            title: 'Signing in locked until the password is reset',
            detail: 'Too many failed attempts in a row.',
        }),
        authenticator_added: () => ({
            title: 'Added a sign-in method',
            detail: meta.name,
        }),
        authenticator_removed: () => ({
            title: 'Removed a sign-in method',
            detail: meta.name,
        }),
        authenticator_removal_refused: () => ({
            title: `Kept a sign-in method ${whose.they} still need`,
            detail: meta.name,
        }),
        enrollment_refused: () => ({
            title: factor
                ? `Couldn’t add the ${factor}`
                : 'Couldn’t add a sign-in method',
            detail:
                meta.reason === 'not_allowed'
                    ? 'This account can’t add one yet.'
                    : 'The code or key wasn’t accepted.',
        }),
        recovery_codes_generated: () => ({ title: 'Made new recovery codes' }),
        recovery_code_used: () => ({
            title: 'Used a recovery code',
            detail:
                meta.remaining === undefined
                    ? null
                    : `${plural(meta.remaining, 'code', 'codes')} left.`,
        }),
        password_changed: () => ({ title: 'Changed the password' }),
        password_reset: () => ({ title: 'Reset the password' }),
        email_change_requested: () => ({
            title: 'Asked to change the email address',
            detail: 'It changes once the new address confirms.',
        }),
        email_changed: () => ({ title: 'Changed the email address' }),
        email_change_reverted: () => ({
            title: 'Undid a change to the email address',
            detail: 'From the link sent to the old address.',
        }),
        // These name the device that was signed out, not the one that
        // signed it out, so the device goes here and not beside the IP.
        device_revoked: () => ({
            title: 'Signed out a device',
            detail: event.device,
        }),
        device_reported: () => ({
            title: 'Signed out a device from a “this wasn’t me” link',
            detail: event.device,
        }),
        sessions_revoked: () => ({
            title: 'Signed out other sessions',
            detail:
                meta.count === undefined
                    ? null
                    : `${plural(meta.count, 'session', 'sessions')} ended.`,
        }),
        session_ended: () => ({
            title: 'A session was ended',
            detail: endedBecause[meta.reason ?? ''],
        }),
        remember_me_reused: () => ({
            title: 'A “remember me” cookie was used twice',
            detail: 'The session ended in both browsers.',
        }),
        access_refused: () => ({
            title:
                refusedAccess[meta.resource ?? ''] ??
                'Asked for something that isn’t this account’s',
        }),
        link_refused: () => ({
            title: 'An emailed link was refused',
            detail: linkRefusedBecause[meta.reason ?? ''],
        }),
        verification_refused: () => ({
            title: 'A sign in was refused by a safeguard',
        }),
        refusals_limited: () => ({
            title: 'More refusals followed, and weren’t listed',
        }),
        protection_bypassed: () => ({
            title: 'A protected detail was changed outside the usual flow',
            detail: meta.reason,
        }),
        clone_suspected: () => ({
            title: 'A security key looked like a copy',
            detail: meta.name,
        }),
    };

    return (
        described[event.type]?.() ?? { title: event.type.replaceAll('_', ' ') }
    );
}

/**
 * Entries whose device is the one they're about (shown as the detail), so
 * the IP beside it is where the request came from, not that device's.
 */
export function namesDevice(type: string): boolean {
    return type === 'device_revoked' || type === 'device_reported';
}

export function activityIcon(type: string): string {
    if (/^(signed_in|confirmed|session_resumed|new_device)$/.test(type)) {
        return 'i-lucide-log-in';
    }

    if (/^(signed_out|session_ended|sessions_revoked|device_)/.test(type)) {
        return 'i-lucide-log-out';
    }

    if (type.startsWith('email_')) {
        return 'i-lucide-mail';
    }

    if (/^(authenticator_|recovery_|password_)/.test(type)) {
        return 'i-lucide-key-round';
    }

    return 'i-lucide-circle-exclamation-point';
}

/**
 * Keyring's four severities, as words in a plain tag (never red or amber).
 * Info has no tag.
 */
export const severities: Record<string, string> = {
    notice: 'Notice',
    warning: 'Warning',
    critical: 'Critical',
};
