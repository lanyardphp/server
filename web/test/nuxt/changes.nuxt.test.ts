import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useChanges } from '~/composables/useChanges';
import { mountInApp } from './in-app';

const { proveWithKey } = vi.hoisted(() => ({ proveWithKey: vi.fn() }));
vi.mock('@entity/keyring/vue-headless', async (original) => ({
    ...(await original<typeof import('@entity/keyring/vue-headless')>()),
    proveWithKey,
}));

let sent: { method: string; url: string; body: unknown }[] = [];
let answers: [number, unknown][] = [];

const toasts = () => useToast().toasts.value;
const frozen = (skip: string[]) =>
    [
        422,
        {
            message: 'Your sign-in methods are frozen for now.',
            errors: {
                authenticator: ['Your sign-in methods are frozen for now.'],
            },
            frozen: {
                reason: 'new-authenticator',
                until: '2026-12-20T12:00:00Z',
                skip,
            },
        },
    ] as [number, unknown];

beforeEach(() => {
    sent = [];
    useToast().clear();
    proveWithKey.mockReset();
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit) => {
            sent.push({
                method: init.method ?? 'GET',
                url,
                body: init.body ? JSON.parse(init.body as string) : undefined,
            });
            const [status, body] = answers.shift() ?? [404, {}];

            return new Response(JSON.stringify(body), {
                status,
                headers: { 'Content-Type': 'application/json' },
            });
        }),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('a change from a person’s own page', () => {
    test('says what worked, and what was refused in the refusal’s own words', async () => {
        const { change } = useChanges();
        answers = [
            [
                200,
                {
                    status: 'device-revoked',
                    message: 'That device has been signed out.',
                },
            ],
            [
                403,
                {
                    status: 'cannot-confirm',
                    message: 'Nothing on your account can confirm this.',
                },
            ],
        ];

        await change('DELETE', '/api/user/devices/d1');
        await change('DELETE', '/api/user/devices/d2');

        expect(toasts().map(({ title, color }) => [title, color])).toEqual([
            ['That device has been signed out.', undefined],
            ['Nothing on your account can confirm this.', 'error'],
        ]);
    });

    test('says nothing of a refusal its page answers itself, or of a step-up it goes to confirm', async () => {
        const { change } = useChanges();
        answers = [
            [
                422,
                {
                    message: 'Enter your password.',
                    errors: { password: ['Enter your password.'] },
                },
            ],
            [423, { message: 'Confirm it’s you.', redirect: '/api/confirm' }],
        ];

        await change(
            'DELETE',
            '/api/user/authenticators/a1',
            {},
            {
                handled: (answer) => answer.errors.password !== undefined,
            },
        );
        await change('DELETE', '/api/user/sessions');

        expect(toasts()).toEqual([]);
    });

    test('while frozen, offers to prove it with one of the person’s keys that could, and sends it again with the proof', async () => {
        const { change } = useChanges();
        const retried = vi.fn();
        const proof = { factor: 'passkey', credential: { id: 'cred' } };
        proveWithKey.mockResolvedValue(proof);
        answers = [
            frozen(['passkey', 'security-key']),
            [200, { status: 'authenticator-removed', message: 'Removed.' }],
        ];

        await change(
            'DELETE',
            '/api/user/authenticators/a1',
            { sign_out_others: false },
            {
                provable: {
                    change: { action: 'remove', target: 'a1' },
                    factors: ['passkey', 'totp'],
                    retried,
                },
            },
        );

        const [offer] = toasts();
        expect(offer?.title).toBe('Your sign-in methods are frozen for now.');
        expect(offer?.actions?.map(({ label }) => label)).toEqual([
            'Use your passkey',
        ]);

        const useKey = offer?.actions?.[0]?.onClick as (
            event: MouseEvent,
        ) => void;
        useKey(new MouseEvent('click'));
        await flushPromises();

        expect(proveWithKey).toHaveBeenCalledWith('passkey', {
            action: 'remove',
            target: 'a1',
        });
        expect(sent.map(({ body }) => body)).toEqual([
            { sign_out_others: false },
            { sign_out_others: false, proof },
        ]);
        expect(retried).toHaveBeenCalledWith(
            expect.objectContaining({ ok: true }),
        );
    });

    test('while frozen, the offer to prove it waits for the person, where a refusal goes after 5 seconds', async () => {
        // UApp's toaster loads its toast component when the first toast comes.
        await import('@nuxt/ui/components/Toast.vue');
        const page = await mountInApp(() => null);
        vi.useFakeTimers({
            toFake: [
                'setTimeout',
                'clearTimeout',
                'requestAnimationFrame',
                'cancelAnimationFrame',
            ],
        });
        const { change } = useChanges();
        answers = [
            frozen(['passkey']),
            [
                403,
                {
                    status: 'cannot-confirm',
                    message: 'Nothing on your account can confirm this.',
                },
            ],
        ];

        await change(
            'DELETE',
            '/api/user/authenticators/a1',
            {},
            {
                provable: {
                    change: { action: 'remove', target: 'a1' },
                    factors: ['passkey'],
                    retried: vi.fn(),
                },
            },
        );
        await change('DELETE', '/api/user/sessions');
        for (const _ of [1, 2, 3]) {
            await flushPromises();
            vi.advanceTimersToNextFrame();
        }
        vi.advanceTimersByTime(60_000);
        await flushPromises();

        expect(toasts().map(({ title }) => title)).toEqual([
            'Your sign-in methods are frozen for now.',
        ]);
        expect(document.body.textContent).toContain('Use your passkey');

        page.unmount();
    });

    test('while frozen with no key of theirs that could, only says so', async () => {
        const { change } = useChanges();
        answers = [frozen(['security-key'])];

        await change(
            'DELETE',
            '/api/user/authenticators/a1',
            {},
            {
                provable: {
                    change: { action: 'remove', target: 'a1' },
                    factors: ['passkey', 'totp'],
                    retried: vi.fn(),
                },
            },
        );

        expect(toasts().map(({ title, actions }) => [title, actions])).toEqual([
            ['Your sign-in methods are frozen for now.', []],
        ]);
    });
});
