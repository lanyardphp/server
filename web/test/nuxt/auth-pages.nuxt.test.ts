import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { h, type Component } from 'vue';
import { DemoLocationPicker } from '#components';
import { go, loadKeyringPage, takeStatus } from '~/composables/api';
import Confirm from '~/pages/confirm/[[factor]].vue';
import Challenge from '~/pages/login/challenge/[[factor]].vue';
import EmailChange from '~/pages/email-changes/[change]/[action]/[token].vue';
import Login from '~/pages/login/index.vue';
import Register from '~/pages/register.vue';
import ResetPassword from '~/pages/reset-password/[token].vue';
import type { Session } from '~/types/api';
import { mountInApp } from './in-app';

const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }));
mockNuxtImport('navigateTo', () => navigateTo);

type Sent = { method: string; url: string; body: unknown };

const guest: Session = {
    user: null,
    name: 'Lanyard',
    now: '2026-12-19T12:00:00+00:00',
    status: null,
    statusMessage: null,
    replaceRecoveryCodes: false,
    demoLocation: null,
    demo: false,
};

const loginProps = {
    canResetPassword: true,
    canRegister: true,
    canSignInWithPassword: true,
    emailSignIn: null,
    status: null,
    providers: [],
    email: '',
    app: null,
    registration: { open: false, invited: false, domains: [] },
};

let sent: Sent[] = [];
let answers: Record<string, [number, unknown]> = {};

/** What the server answers, by method and path with its query. */
function answering(given: Record<string, [number, unknown]>) {
    answers = { 'GET /api/session': [200, guest], ...given };
}

const wentTo = () => navigateTo.mock.calls.map(([to]) => to as string);

beforeEach(() => {
    sent = [];
    answering({});
    navigateTo.mockReset();
    useState('session').value = null;
    useState('flashed-status').value = null;
    useState('flashed-errors').value = {};
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit) => {
            const method = init.method ?? 'GET';
            sent.push({
                method,
                url,
                body: init.body ? JSON.parse(init.body as string) : undefined,
            });
            const [status, body] = answers[`${method} ${url}`] ?? [404, {}];

            return new Response(status === 204 ? null : JSON.stringify(body), {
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

describe('a status reaches the page it sends the browser to', () => {
    test('an answer’s message, once', async () => {
        await go({
            page: 'login',
            redirect: '/api/login',
            status: 'registration-received',
            httpStatus: null,
            answer: { message: 'Thanks for registering.' },
        });

        expect(wentTo()).toEqual(['/login']);
        expect(await takeStatus()).toBe('Thanks for registering.');
        expect(await takeStatus()).toBeNull();
    });

    test('after a full page load, what the server flashed for it, once', async () => {
        answering({
            'GET /api/session': [
                200,
                {
                    ...guest,
                    status: 'device-reported',
                    statusMessage: 'Signed out.',
                },
            ],
        });

        expect(await takeStatus()).toBe('Signed out.');
        expect(await takeStatus()).toBeNull();
    });

    test('a step-up’s 423 carries no status to the confirm page', async () => {
        await go({
            page: 'confirm',
            redirect: '/api/confirm',
            status: null,
            httpStatus: 423,
            answer: { message: 'Confirm it’s you.' },
        });

        expect(await takeStatus()).toBeNull();
    });
});

describe("a Keyring page's props", () => {
    test('come from the same path under /api, query and all', async () => {
        await useRouter().push(
            '/devices/01abc/report?expires=1766140200&signature=ab12',
        );
        const props = { device: 'Firefox', url: '/api/devices/01abc/report' };
        answering({
            'GET /api/devices/01abc/report?expires=1766140200&signature=ab12': [
                200,
                { page: 'device-report', props },
            ],
        });

        expect(await loadKeyringPage()).toEqual({
            props,
            refused: null,
            linkGone: false,
        });
    });

    test('or the message of an answer that refuses the page', async () => {
        await useRouter().push('/email/verify/1/abc?expires=1&signature=ab12');
        answering({
            'GET /api/email/verify/1/abc?expires=1&signature=ab12': [
                429,
                { message: 'Too Many Attempts.' },
            ],
        });

        expect(await loadKeyringPage()).toEqual({
            props: null,
            refused: 'Too Many Attempts.',
            linkGone: false,
        });
        expect(wentTo()).toEqual([]);
    });

    test.each([
        [
            '/email-changes/1/confirm/bad',
            404,
            'No query results for model [Keyring\\Models\\PendingChange] 1',
        ],
        [
            '/devices/01abc/report?expires=1&signature=bad',
            403,
            'Invalid signature.',
        ],
        [
            '/email/verify/1/abc?expires=1&signature=bad',
            403,
            'Invalid signature.',
        ],
    ])(
        'on a page an emailed link opens, a link whose record is gone or whose signature fails is gone, without the refusal’s words: %s',
        async (path, status, message) => {
            await useRouter().push(path);
            answering({ [`GET /api${path}`]: [status, { message }] });

            expect(await loadKeyringPage()).toEqual({
                props: null,
                refused: null,
                linkGone: true,
            });
            expect(wentTo()).toEqual([]);
        },
    );

    test('a 404 is no gone link on a page no emailed link opens', async () => {
        await useRouter().push('/login/challenge/sms');
        answering({
            'GET /api/login/challenge/sms': [404, { message: 'Not Found' }],
        });

        expect(await loadKeyringPage()).toEqual({
            props: null,
            refused: 'Not Found',
            linkGone: false,
        });
    });

    test('a guest’s page sends someone signed in to the dashboard, unasked', async () => {
        await useRouter().push('/login');
        answering({
            'GET /api/session': [
                200,
                {
                    ...guest,
                    user: {
                        name: 'Ada',
                        email: 'ada@example.test',
                        emailVerified: true,
                        adminConsole: false,
                    },
                },
            ],
        });

        expect(await loadKeyringPage({ forGuests: true })).toEqual({
            props: null,
            refused: null,
            linkGone: false,
        });
        expect(sent.map(({ url }) => url)).toEqual(['/api/session']);
        expect(wentTo()).toEqual(['/dashboard']);
    });

    test('a guest’s page stays put while /api/session fails, asking it twice, with no status to show', async () => {
        await useRouter().push('/login');
        answering({
            'GET /api/session': [503, { message: 'Service Unavailable' }],
            'GET /api/login': [200, { page: 'login', props: loginProps }],
        });

        expect(await loadKeyringPage({ forGuests: true })).toEqual({
            props: loginProps,
            refused: null,
            linkGone: false,
        });
        expect(sent.map(({ url }) => url)).toEqual([
            '/api/session',
            '/api/session',
            '/api/login',
        ]);
        expect(wentTo()).toEqual([]);
        expect(await takeStatus()).toBeNull();
    });
});

describe('the login page', () => {
    test('points to the demo accounts where they exist', async () => {
        answering({
            'GET /api/session': [200, { ...guest, demo: true }],
            'GET /api/login': [200, { page: 'login', props: loginProps }],
        });
        const page = await mountInApp(() => h(Login), '/login');

        expect(page.text()).toContain(
            'Trying the demo? The accounts are on the home page.',
        );

        page.unmount();
    });

    test('says nothing of a demo where its accounts don’t exist', async () => {
        answering({
            'GET /api/login': [200, { page: 'login', props: loginProps }],
        });
        const page = await mountInApp(() => h(Login), '/login');

        expect(page.text()).toContain('Sign in');
        expect(page.text()).not.toMatch(/demo/i);

        page.unmount();
    });

    test('asks for the email first and sends nothing until the password', async () => {
        answering({
            'GET /api/login': [200, { page: 'login', props: loginProps }],
        });
        const page = await mountInApp(() => h(Login), '/login');

        expect(page.find('#password').exists()).toBe(false);
        await page.get('#email').setValue('ada@example.test');
        await page.get('form').trigger('submit');
        await flushPromises();

        expect(page.find('#password').exists()).toBe(true);
        expect(page.text()).toContain('Sign in');
        expect(sent.filter(({ method }) => method !== 'GET')).toEqual([]);

        page.unmount();
    });

    test('starts at the password for a login_hint, naming the app, and posts it all', async () => {
        answering({
            'GET /api/login': [
                200,
                {
                    page: 'login',
                    props: {
                        ...loginProps,
                        email: 'ada@example.test',
                        app: 'Payroll',
                    },
                },
            ],
            'POST /api/login': [
                202,
                {
                    status: 'challenge',
                    page: 'challenge',
                    redirect: '/api/login/challenge',
                },
            ],
        });
        const page = await mountInApp(() => h(Login), '/login');

        expect(page.get('main').text()).toContain('to continue to Payroll');
        await page.get('#password').setValue('a passphrase');
        await page.get('form').trigger('submit');
        await flushPromises();

        expect(sent.at(-1)).toEqual({
            method: 'POST',
            url: '/api/login',
            body: {
                email: 'ada@example.test',
                password: 'a passphrase',
                remember: false,
            },
        });
        expect(wentTo()).toEqual(['/login/challenge']);

        page.unmount();
    });

    test('shows the status that sent the browser here, as a status', async () => {
        useState('flashed-status').value = 'Your password has been reset.';
        answering({
            'GET /api/login': [200, { page: 'login', props: loginProps }],
        });
        const page = await mountInApp(() => h(Login), '/login');

        expect(page.get('[role=status]').text()).toBe(
            'Your password has been reset.',
        );

        page.unmount();
    });

    test.each([
        [{ open: false, invited: false, domains: [] }, false],
        [{ open: false, invited: true, domains: [] }, true],
        [{ open: false, invited: false, domains: ['example.test'] }, true],
    ])(
        'offers to sign up only to whoever may (%j)',
        async (registration, offered) => {
            answering({
                'GET /api/login': [
                    200,
                    { page: 'login', props: { ...loginProps, registration } },
                ],
            });
            const page = await mountInApp(() => h(Login), '/login');

            expect(page.find('a[href="/register"]').exists()).toBe(offered);
            expect(page.text().includes('Ask your admin for an invite.')).toBe(
                !offered,
            );

            page.unmount();
        },
    );
});

describe('the challenge page', () => {
    const challenge = {
        purpose: 'confirm',
        factor: 'totp',
        authenticator: { factor: 'totp', id: '1', name: 'Phone' },
        challenge: {},
        alternatives: [
            {
                factor: 'recovery',
                id: '2',
                name: 'Recovery codes',
                remaining: 8,
            },
        ],
        canTrustDevice: false,
        expiresAt: '2026-12-19T12:10:00+00:00',
        app: 'Payroll',
    };

    test('names the app asking for a recent check, and labels the code for screen readers', async () => {
        answering({
            'GET /api/login/challenge': [
                200,
                { page: 'confirm', props: challenge },
            ],
        });
        const page = await mountInApp(() => h(Challenge), '/login/challenge');

        expect(page.get('h1').text()).toBe('Payroll needs a recent check');
        expect(page.get('label[for=code]').text()).toBe(
            'Code from your authenticator app',
        );
        expect(page.get('#code').attributes('autocomplete')).toBe(
            'one-time-code',
        );

        page.unmount();
    });

    test('says when it’s the admin console asking again', async () => {
        answering({
            'GET /api/confirm': [
                200,
                {
                    page: 'confirm',
                    props: { ...challenge, app: null, for: 'console' },
                },
            ],
        });
        const page = await mountInApp(() => h(Confirm), '/confirm');

        expect(page.get('h1').text()).toBe('Confirm it’s you');
        expect(page.get('h1 + p').text()).toBe(
            'The admin console needs a recent check. Enter the 6-digit code from your authenticator app.',
        );

        page.unmount();
    });

    test('loads the factor its address names', async () => {
        answering({
            'GET /api/login/challenge/recovery': [
                200,
                {
                    page: 'challenge',
                    props: {
                        ...challenge,
                        purpose: 'login',
                        factor: 'recovery',
                    },
                },
            ],
        });
        const page = await mountInApp(
            () => h(Challenge),
            '/login/challenge/recovery',
        );

        expect(page.get('h1').text()).toBe('Verify it’s you');
        // The seal at rest, at the challenge's smaller size.
        expect(page.get('[aria-label="No session yet"]').classes()).toContain(
            'size-10',
        );
        expect(page.get('label[for=code]').text()).toBe('Recovery code');
        expect(page.get('#code').attributes('aria-describedby')).toBeTruthy();

        page.unmount();
    });

    test('“Try another way” says whether its list is open', async () => {
        answering({
            'GET /api/login/challenge': [
                200,
                { page: 'confirm', props: challenge },
            ],
        });
        const page = await mountInApp(() => h(Challenge), '/login/challenge');
        const toggle = page.get('button[aria-controls=alternatives]');

        expect(toggle.attributes('aria-expanded')).toBe('false');
        await toggle.trigger('click');
        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect(page.get('#alternatives').text()).toContain('Recovery codes');

        page.unmount();
    });
});

test('registration by invitation only says how to get one, with no form', async () => {
    answering({
        'GET /api/register': [
            200,
            {
                page: 'register',
                props: {
                    registration: { open: false, invited: false, domains: [] },
                },
            },
        ],
    });
    const page = await mountInApp(() => h(Register), '/register');

    expect(page.get('h1').text()).toBe('Registration is by invitation');
    expect(page.find('form').exists()).toBe(false);

    page.unmount();
});

test('a refused registration keeps the passwords as typed, to put right what was refused', async () => {
    answering({
        'GET /api/register': [
            200,
            {
                page: 'register',
                props: {
                    registration: { open: true, invited: false, domains: [] },
                },
            },
        ],
        'POST /api/register': [
            422,
            {
                message: 'The name field is required.',
                errors: { name: ['The name field is required.'] },
            },
        ],
    });
    const page = await mountInApp(() => h(Register), '/register');

    await page.get('#email').setValue('ada@example.test');
    await page.get('#password').setValue('a long passphrase');
    await page.get('#password_confirmation').setValue('a long passphrase');
    await page.get('form').trigger('submit');
    await flushPromises();

    expect(page.text()).toContain('The name field is required.');
    expect((page.get('#password').element as HTMLInputElement).value).toBe(
        'a long passphrase',
    );
    expect(
        (page.get('#password_confirmation').element as HTMLInputElement).value,
    ).toBe('a long passphrase');

    page.unmount();
});

test('a refused password reset keeps the passwords as typed', async () => {
    await useRouter().push('/reset-password/a-token?email=ada%40example.test');
    answering({
        'GET /api/reset-password/a-token?email=ada%40example.test': [
            200,
            {
                page: 'reset-password',
                props: { token: 'a-token', email: 'ada@example.test' },
            },
        ],
        'POST /api/reset-password': [
            422,
            {
                message: 'The password field confirmation does not match.',
                errors: {
                    password: [
                        'The password field confirmation does not match.',
                    ],
                },
            },
        ],
    });
    const page = await mountInApp(
        () => h(ResetPassword),
        '/reset-password/a-token?email=ada%40example.test',
    );

    await page.get('#password').setValue('a long passphrase');
    await page.get('#password_confirmation').setValue('a long passphrase.');
    await page.get('form').trigger('submit');
    await flushPromises();

    expect(page.text()).toContain(
        'The password field confirmation does not match.',
    );
    expect((page.get('#password').element as HTMLInputElement).value).toBe(
        'a long passphrase',
    );
    expect(
        (page.get('#password_confirmation').element as HTMLInputElement).value,
    ).toBe('a long passphrase.');

    page.unmount();
});

test('an email change link posts its token in the body, to the address without it', async () => {
    await useRouter().push('/email-changes/9/confirm/the-token');
    answering({
        'GET /api/email-changes/9/confirm/the-token': [
            200,
            {
                page: 'email-change',
                props: {
                    action: 'confirm',
                    url: '/api/email-changes/9/confirm',
                    token: 'the-token',
                },
            },
        ],
        'POST /api/email-changes/9/confirm': [
            200,
            {
                status: 'email-changed',
                message: 'Changed.',
                redirect: '/dashboard',
            },
        ],
    });
    const page = await mountInApp(
        () => h(EmailChange),
        '/email-changes/9/confirm/the-token',
    );

    await page.get('form').trigger('submit');
    await flushPromises();

    expect(sent.at(-1)).toEqual({
        method: 'POST',
        url: '/api/email-changes/9/confirm',
        body: { token: 'the-token' },
    });
    // Leaving a page an emailed link opened loads the next one in full.
    expect(navigateTo).toHaveBeenLastCalledWith('/dashboard', {
        external: true,
    });

    page.unmount();
});

test('an email change link that no longer works says so in a heading of its own, titled for what it was for', async () => {
    await useRouter().push('/email-changes/1/confirm/bad');
    answering({
        'GET /api/email-changes/1/confirm/bad': [
            404,
            {
                message:
                    'No query results for model [Keyring\\Models\\PendingChange] 1',
            },
        ],
    });
    const page = await mountInApp(
        () => h(EmailChange),
        '/email-changes/1/confirm/bad',
    );
    await flushPromises();

    expect(page.get('h1').text()).toBe('This link no longer works');
    expect(page.text()).toContain('Start again from your account.');
    expect(page.text()).not.toContain('No query results');
    expect(page.text()).not.toContain('Someone asked to change');
    expect(page.find('form').exists()).toBe(false);
    const head = await useNuxtApp().runWithContext(() => injectHead());
    const titles = [...head.entries.values()].map(
        ({ input }) => (input as { title?: string }).title,
    );
    expect(titles).toContain('Confirm email change');
    expect(titles).not.toContain('Undo email change');

    page.unmount();
});

test.each([
    ['/reset-password/a-token', true],
    ['/email/verify/1/a-hash', true],
    ['/email-changes/1/revert/a-token', true],
    ['/devices/01abc/report', true],
    ['/login', false],
    ['/email/verify', false],
])('%s is a page an emailed link opens: %s', (path, emailedLink) => {
    expect(useRouter().resolve(path).meta.emailedLink === true).toBe(
        emailedLink,
    );
});

test('the demo’s location picker says which place is picked, once the server took it', async () => {
    answering({ 'POST /api/demo-location': [204, null] });
    const page = await mountInApp(() =>
        h(DemoLocationPicker as Component, {
            location: {
                current: 'london',
                places: {
                    london: { city: 'London', country: 'GB' },
                    tokyo: { city: 'Tokyo', country: 'JP' },
                },
            },
        }),
    );
    const [london, tokyo] = page.findAll('[role=group] button');

    expect(london!.attributes('aria-pressed')).toBe('true');
    await tokyo!.trigger('click');
    await flushPromises();

    expect(sent).toEqual([
        { method: 'POST', url: '/api/demo-location', body: { place: 'tokyo' } },
    ]);
    expect(london!.attributes('aria-pressed')).toBe('false');
    expect(tokyo!.attributes('aria-pressed')).toBe('true');

    page.unmount();
});

test('the demo’s location picker keeps the place the server holds when it refuses another', async () => {
    answering({ 'POST /api/demo-location': [422, { message: 'No.' }] });
    const page = await mountInApp(() =>
        h(DemoLocationPicker as Component, {
            location: {
                current: 'london',
                places: {
                    london: { city: 'London', country: 'GB' },
                    tokyo: { city: 'Tokyo', country: 'JP' },
                },
            },
        }),
    );
    const [london, tokyo] = page.findAll('[role=group] button');

    await tokyo!.trigger('click');
    await flushPromises();

    expect(sent).toEqual([
        { method: 'POST', url: '/api/demo-location', body: { place: 'tokyo' } },
    ]);
    expect(london!.attributes('aria-pressed')).toBe('true');
    expect(tokyo!.attributes('aria-pressed')).toBe('false');

    page.unmount();
});
