import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { h } from 'vue';
import { useEmailChange } from '~/composables/useEmailChange';
import Profile from '~/pages/settings/profile.vue';
import type { ProfilePage, Session } from '~/types/api';
import { mountInApp } from './in-app';

const { getCredential, navigateTo, supportsWebAuthn } = vi.hoisted(() => ({
    getCredential: vi.fn(),
    navigateTo: vi.fn(),
    supportsWebAuthn: vi.fn(),
}));
vi.mock('@entity/keyring/vue-headless', async (original) => ({
    ...(await original<typeof import('@entity/keyring/vue-headless')>()),
    getCredential,
    supportsWebAuthn,
}));
mockNuxtImport('navigateTo', () => navigateTo);

let sent: { method: string; url: string; body: unknown }[] = [];
/** What the server answers, by method and path, each in turn. */
let answers: Record<string, [number, unknown][]> = {};

const options = { challenge: 'abc', rpId: 'lanyard.test' };
const credential = { id: 'cred', response: { signature: 'sig' } };
const requested = [
    200,
    {
        status: 'email-change-requested',
        message: 'Check your inbox to confirm the new address.',
    },
] as [number, unknown];

function emailChange(keys: string[] = ['passkey']) {
    const heard = vi.fn();
    const change = useEmailChange(() => keys, heard);
    change.form.email = 'new@example.test';

    return { ...change, heard };
}

beforeEach(() => {
    sent = [];
    answers = {};
    getCredential.mockReset();
    navigateTo.mockReset();
    supportsWebAuthn.mockReturnValue(true);
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit) => {
            const method = init.method ?? 'GET';
            sent.push({
                method,
                url,
                body: init.body ? JSON.parse(init.body as string) : undefined,
            });
            const [status, body] = answers[`${method} ${url}`]?.shift() ?? [
                404,
                {},
            ];

            return new Response(JSON.stringify(body), {
                status,
                headers: { 'Content-Type': 'application/json' },
            });
        }),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('an email change', () => {
    test('offers each key that can sign it, where the browser can use one', () => {
        expect(emailChange(['passkey', 'security-key']).signers.value).toEqual([
            { factor: 'passkey', name: 'passkey' },
            { factor: 'security-key', name: 'security key' },
        ]);

        supportsWebAuthn.mockReturnValue(false);
        expect(emailChange(['passkey']).signers.value).toEqual([]);
    });

    test('without a key, asks for the new address alone, for both addresses to confirm', async () => {
        const { form, request, heard } = emailChange();
        answers = { 'POST /api/user/email': [requested] };

        await request();

        expect(sent).toEqual([
            {
                method: 'POST',
                url: '/api/user/email',
                body: { email: 'new@example.test' },
            },
        ]);
        expect(getCredential).not.toHaveBeenCalled();
        expect(heard).toHaveBeenCalledWith(
            expect.objectContaining({ ok: true, data: requested[1] }),
        );
        expect(form.email).toBe('');
    });

    test('with a key, has it sign a challenge for this address and sends the proof with the change', async () => {
        const { form, requestSignedWith, heard } = emailChange();
        getCredential.mockResolvedValue(credential);
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [200, { options }],
            ],
            'POST /api/user/email': [requested],
        };

        await requestSignedWith('passkey');

        expect(sent).toEqual([
            {
                method: 'POST',
                url: '/api/user/authenticators/passkey/proof-options',
                body: { action: 'email', target: 'new@example.test' },
            },
            {
                method: 'POST',
                url: '/api/user/email',
                body: {
                    email: 'new@example.test',
                    proof: { factor: 'passkey', credential },
                },
            },
        ]);
        expect(getCredential).toHaveBeenCalledWith(options);
        expect(heard).toHaveBeenCalledOnce();
        expect(form.processing).toBe(false);
    });

    test('a key Keyring won’t ask says why beside the buttons, and nothing changes', async () => {
        const { form, requestSignedWith, heard } = emailChange();
        const refusal =
            'Only a sign-in method you’ve had for a while, since before you signed in, can do this now.';
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [422, { message: refusal, errors: { proof: [refusal] } }],
            ],
        };

        await requestSignedWith('passkey');

        expect(sent).toHaveLength(1);
        expect(getCredential).not.toHaveBeenCalled();
        expect(form.errors).toEqual({ proof: refusal });
        expect(heard).not.toHaveBeenCalled();
    });

    test('a proof Keyring refuses says why beside the buttons', async () => {
        const { form, requestSignedWith, heard } = emailChange();
        getCredential.mockResolvedValue(credential);
        const refusal = 'That didn’t prove it’s you. Try again.';
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [200, { options }],
            ],
            'POST /api/user/email': [
                [422, { message: refusal, errors: { proof: [refusal] } }],
            ],
        };

        await requestSignedWith('passkey');

        expect(form.errors).toEqual({ proof: refusal });
        expect(heard).not.toHaveBeenCalled();
        expect(form.email).toBe('new@example.test');
    });

    test('a closed prompt sends nothing and says nothing', async () => {
        const { form, requestSignedWith } = emailChange();
        getCredential.mockRejectedValue(
            new DOMException('The prompt was closed.', 'NotAllowedError'),
        );
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [200, { options }],
            ],
        };

        await requestSignedWith('passkey');

        expect(sent.map(({ url }) => url)).toEqual([
            '/api/user/authenticators/passkey/proof-options',
        ]);
        expect(form.errors).toEqual({});
        expect(form.processing).toBe(false);
    });

    test('a key the browser can’t use says so beside the buttons', async () => {
        const { form, requestSignedWith } = emailChange();
        getCredential.mockRejectedValue(
            new Error(
                'This browser does not support passkeys or security keys.',
            ),
        );
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [200, { options }],
            ],
        };

        await requestSignedWith('passkey');

        expect(sent).toHaveLength(1);
        expect(form.errors.proof).toBeTruthy();
    });

    test('a session that needs a recent check goes to the confirm page before the key is asked', async () => {
        const { form, requestSignedWith } = emailChange();
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [
                    423,
                    { message: 'Confirm it’s you.', redirect: '/api/confirm' },
                ],
            ],
        };

        await requestSignedWith('passkey');

        expect(navigateTo.mock.calls.map(([to]) => to)).toEqual(['/confirm']);
        expect(getCredential).not.toHaveBeenCalled();
        expect(form.errors).toEqual({});
    });
});

describe('the profile page', () => {
    const session: Session = {
        user: {
            name: 'Ada Lovelace',
            email: 'ada@example.test',
            emailVerified: true,
            adminConsole: false,
        },
        name: 'Lanyard',
        now: '2026-12-19T12:00:00+00:00',
        status: null,
        statusMessage: null,
        replaceRecoveryCodes: false,
        demoLocation: null,
        demo: false,
    };
    const profile: ProfilePage = {
        mustVerifyEmail: true,
        pendingEmail: null,
        emailChangeKeys: ['passkey'],
    };

    async function openProfile() {
        useState('session').value = null;
        answers = {
            'GET /api/session': [[200, session]],
            'GET /api/settings/profile': [[200, profile]],
            ...answers,
        };
        const page = await mountInApp(() => h(Profile), '/settings/profile');
        await page.get('input[name=email]').setValue('new@example.test');

        return page;
    }

    test('offers the person’s key beside the plain confirmation, and says what it spares them', async () => {
        const page = await openProfile();

        expect(
            page.findAll('button[type=submit]').map((button) => button.text()),
        ).toContain('Confirm with your passkey');
        expect(page.text()).toContain(
            'Can’t open your current mailbox? Confirm with your passkey instead, and only the new address needs to confirm.',
        );

        page.unmount();
    });

    test('the key’s button sends the change signed by it', async () => {
        getCredential.mockResolvedValue(credential);
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [200, { options }],
            ],
            'POST /api/user/email': [requested],
            'GET /api/settings/profile': [
                [200, profile],
                [
                    200,
                    {
                        ...profile,
                        pendingEmail: {
                            email: 'new@example.test',
                            confirmed: false,
                            needsCurrentConfirmation: false,
                            expiresAt: '2026-12-20T12:00:00Z',
                        },
                    },
                ],
            ],
        };
        const page = await openProfile();

        await page.get('button[value=passkey]').trigger('click');
        await flushPromises();

        expect(sent.find(({ url }) => url === '/api/user/email')?.body).toEqual(
            {
                email: 'new@example.test',
                proof: { factor: 'passkey', credential },
            },
        );
        expect(page.text()).toContain(
            'Changing to new@example.test. Waiting for the new address to confirm.',
        );
        expect(page.text()).not.toContain('Your current address needs to');
        expect(page.text()).toContain(
            'Check your inbox to confirm the new address.',
        );

        page.unmount();
    });

    test('a key Keyring won’t ask says why, describing the key’s button', async () => {
        const refusal =
            'Only a sign-in method you’ve had for a while, since before you signed in, can do this now.';
        answers = {
            'POST /api/user/authenticators/passkey/proof-options': [
                [422, { message: refusal, errors: { proof: [refusal] } }],
            ],
        };
        const page = await openProfile();

        await page.get('button[value=passkey]').trigger('click');
        await flushPromises();

        expect(page.get('#email-proof').text()).toBe(refusal);
        expect(
            page.get('button[value=passkey]').attributes('aria-describedby'),
        ).toBe('email-proof');
        expect(sent.map(({ url }) => url)).not.toContain('/api/user/email');

        page.unmount();
    });
});
