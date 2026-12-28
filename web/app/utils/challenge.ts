import type { ChallengeProps } from '@entity/keyring/vue-headless';
import type { ChallengePage } from '~/types/api';

/** How many digits a numeric code has: Keyring says for emailed ones. */
export function codeLength(props: ChallengeProps): number {
    return props.factor === 'email-code'
        ? Number(props.challenge.length ?? 8)
        : 6;
}

/** What each factor is called in "Try another way", for an option without a hint. */
export const factorLabels: Record<string, string> = {
    password: 'Password',
    passkey: 'Passkey',
    'security-key': 'Security key',
    totp: 'Authenticator app',
    'email-code': 'Email code',
    recovery: 'Recovery code',
};

/** Each factor's icon in "Try another way". */
export const factorIcons: Record<string, string> = {
    password: 'i-lucide-key-round',
    passkey: 'i-lucide-fingerprint',
    'security-key': 'i-lucide-usb',
    totp: 'i-lucide-smartphone',
    'email-code': 'i-lucide-mail',
    recovery: 'i-lucide-life-buoy',
};

/** What a step-up asks for depends on the account: the strongest proof it has. */
const confirmCopy: Record<string, string> = {
    'security-key':
        'This changes how you sign in, so we need your security key: the strongest proof your account has.',
    passkey:
        'This changes how you sign in, so we need your passkey: the strongest proof your account has.',
};

/** The same, when it's the admin console asking again. */
const consoleCopy: Record<string, string> = {
    'security-key':
        'The admin console needs a recent check with your security key: the strongest proof your account has.',
    passkey:
        'The admin console needs a recent check with your passkey: the strongest proof your account has.',
};

/**
 * The page's heading and what to do under it, for what it's asked for:
 * signing in, an app's recent check, the admin console's, or confirming a
 * change. An emailed code names where it went (`recipient`), on a line of
 * its own.
 */
export function challengeHeading(
    props: ChallengeProps,
    app: string | null,
    asking: ChallengePage['for'] = null,
): { title: string; description: string; recipient: string | null } {
    const { text, recipient } = prompt(props);

    if (props.purpose === 'login') {
        return { title: 'Verify it’s you', description: text, recipient };
    }

    // An app's authorize request asked for a check (max_age, prompt=login or
    // a level the session hasn't reached).
    if (app !== null) {
        return {
            title: `${app} needs a recent check`,
            description: `${app} asks you to confirm it’s you again. ${text}`,
            recipient,
        };
    }

    const forConsole = asking === 'console';
    const copy = (forConsole ? consoleCopy : confirmCopy)[props.factor];

    return copy === undefined
        ? {
              title: 'Confirm it’s you',
              description: forConsole
                  ? `The admin console needs a recent check. ${text}`
                  : `This changes how you sign in, so we need to check it’s really you. ${text}`,
              recipient,
          }
        : { title: 'Confirm it’s you', description: copy, recipient: null };
}

/** What to do, under the heading. */
function prompt(props: ChallengeProps): {
    text: string;
    recipient: string | null;
} {
    const only = (text: string) => ({ text, recipient: null });

    switch (props.factor) {
        case 'password':
            return only('Enter your password to continue.');
        case 'totp':
            return only(
                `Enter the ${codeLength(props)}-digit code from your authenticator app.`,
            );
        case 'email-code':
            return {
                text: props.challenge.sent
                    ? `Enter the ${codeLength(props)}-digit code we sent to`
                    : 'We’ll email a code to',
                recipient: props.authenticator.hint ?? null,
            };
        case 'recovery':
            return only('Enter one of the recovery codes you saved.');
        case 'passkey':
            return only('Use your passkey to continue.');
        case 'security-key':
            return only(
                `Insert and tap your security key (${props.authenticator.name}).`,
            );
        default:
            return only('Use one of your sign-in methods to continue.');
    }
}
