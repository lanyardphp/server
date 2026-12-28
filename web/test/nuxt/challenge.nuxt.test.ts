import type { ChallengeProps } from '@entity/keyring/vue-headless';
import { describe, expect, test } from 'vitest';
import { challengeHeading, codeLength } from '~/utils/challenge';

function asking(changes: Partial<ChallengeProps>): ChallengeProps {
    return {
        purpose: 'login',
        factor: 'totp',
        authenticator: { factor: 'totp', id: '1', name: 'Phone' },
        challenge: {},
        alternatives: [],
        canTrustDevice: false,
        expiresAt: '2026-12-19T12:10:00+00:00',
        ...changes,
    };
}

describe('the heading says what is asked, and why', () => {
    test('signing in', () => {
        expect(challengeHeading(asking({}), 'Payroll')).toEqual({
            title: 'Verify it’s you',
            description: 'Enter the 6-digit code from your authenticator app.',
            recipient: null,
        });
    });

    test('an app’s recent check names the app', () => {
        expect(
            challengeHeading(
                asking({ purpose: 'confirm', factor: 'password' }),
                'Payroll',
            ),
        ).toEqual({
            title: 'Payroll needs a recent check',
            description:
                'Payroll asks you to confirm it’s you again. Enter your password to continue.',
            recipient: null,
        });
    });

    test('a change of how they sign in asks for the strongest proof the account has', () => {
        expect(
            challengeHeading(
                asking({
                    purpose: 'confirm',
                    factor: 'security-key',
                    authenticator: {
                        factor: 'security-key',
                        id: '2',
                        name: 'YubiKey',
                    },
                }),
                null,
            ),
        ).toEqual({
            title: 'Confirm it’s you',
            description:
                'This changes how you sign in, so we need your security key: the strongest proof your account has.',
            recipient: null,
        });
    });

    test('the admin console asking again says so', () => {
        expect(
            challengeHeading(asking({ purpose: 'confirm' }), null, 'console'),
        ).toEqual({
            title: 'Confirm it’s you',
            description:
                'The admin console needs a recent check. Enter the 6-digit code from your authenticator app.',
            recipient: null,
        });
    });

    test.each([
        ['security-key', 'security key'],
        ['passkey', 'passkey'],
    ])(
        'the admin console asks for the strongest proof the account has (%s)',
        (factor, called) => {
            expect(
                challengeHeading(
                    asking({
                        purpose: 'confirm',
                        factor,
                        authenticator: { factor, id: '2', name: 'YubiKey' },
                    }),
                    null,
                    'console',
                ).description,
            ).toBe(
                `The admin console needs a recent check with your ${called}: the strongest proof your account has.`,
            );
        },
    );

    test.each([
        [false, 'We’ll email a code to'],
        [true, 'Enter the 8-digit code we sent to'],
    ])(
        'an emailed code names the address it goes to (sent: %s)',
        (sent, description) => {
            expect(
                challengeHeading(
                    asking({
                        factor: 'email-code',
                        authenticator: {
                            factor: 'email-code',
                            id: '3',
                            name: 'Email',
                            hint: 'a…@example.test',
                        },
                        challenge: { sent, length: 8 },
                    }),
                    null,
                ),
            ).toEqual({
                title: 'Verify it’s you',
                description,
                recipient: 'a…@example.test',
            });
        },
    );

    test('a factor it doesn’t know still says something', () => {
        expect(
            challengeHeading(asking({ factor: 'carrier-pigeon' }), null)
                .description,
        ).toBe('Use one of your sign-in methods to continue.');
    });
});

test('a code has six digits, an emailed one as many as Keyring says', () => {
    expect(codeLength(asking({}))).toBe(6);
    expect(
        codeLength(asking({ factor: 'email-code', challenge: { length: 10 } })),
    ).toBe(10);
    expect(codeLength(asking({ factor: 'email-code' }))).toBe(8);
});
