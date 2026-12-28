import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { h, type Component } from 'vue';
import Consent from '~/pages/interaction/consent.vue';
import ErrorPage from '~/pages/interaction/error.vue';
import Logout from '~/pages/interaction/logout.vue';
import NoAccess from '~/pages/interaction/no-access.vue';
import type { Session } from '~/types/api';
import { mountInApp } from './in-app';

const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }));
mockNuxtImport('navigateTo', () => navigateTo);

type Sent = { method: string; url: string; body: unknown };

const session: Session = {
    user: {
        name: 'Ada',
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

/** A handle as Lanyard makes them: 32 random bytes, base64url. */
const HANDLE = 'aB3-_cD4eF5gH6iJ7kL8mN9oP0qR1sT2uV3wX4yZ5a6';

const appT = { name: 'App T', host: null };

let sent: Sent[] = [];
let answers: Record<string, [number, unknown]> = {};

/** What the server answers, by method and path. */
function answering(given: Record<string, [number, unknown]>) {
    answers = { 'GET /api/session': [200, session], ...given };
}

const wentTo = () => navigateTo.mock.calls;

/** The page of this kind as the browser opens it, with its handle. */
async function open(page: Component, kind: string, shown?: object) {
    answering({
        [`GET /oauth/interactions/${kind}/${HANDLE}`]:
            shown === undefined
                ? [404, { message: 'Not Found' }]
                : [200, { kind, ...shown }],
        ...answers,
    });

    return mountInApp(() => h(page), `/interaction/${kind}?handle=${HANDLE}`);
}

beforeEach(() => {
    sent = [];
    answers = {};
    navigateTo.mockReset();
    useState('session').value = null;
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

describe.each([
    [
        'consent',
        Consent,
        {
            status: 200,
            client: appT,
            app: null,
            redirectHost: 't.test',
            loopback: false,
            scopes: [],
            continue: false,
        },
    ],
    [
        'no-access',
        NoAccess,
        { status: 403, client: appT, pending: false, requestable: true },
    ],
    ['logout', Logout, { status: 200, client: null }],
    ['error', ErrorPage, { status: 400, reason: 'No.' }],
])('the %s page', (kind, page, shown) => {
    test('stands in the sign-in pages’ layout with the theme switch and one heading', async () => {
        const mounted = await open(page, kind, shown);

        expect(mounted.findAll('h1')).toHaveLength(1);
        expect(mounted.find('[role=group][aria-label=Theme]').exists()).toBe(
            true,
        );
        expect(mounted.get('footer').text()).toContain('Runs on Lanyard');

        mounted.unmount();
    });

    test('says it has expired for a handle Lanyard doesn’t know', async () => {
        const mounted = await open(page, kind);

        expect(mounted.get('h1').text()).toBe('That didn’t work');
        expect(mounted.text()).toContain('This page has expired.');
        expect(mounted.get('a[href="/"]').text()).toBe('Go to Lanyard');

        mounted.unmount();
    });
});

/**
 * The card a pressed button was on goes, and the button with it: focus
 * would fall to the body, with nothing said.
 */
test.each([
    [
        'consent',
        'Allow',
        Consent,
        {
            status: 200,
            client: appT,
            app: null,
            redirectHost: 't.test',
            loopback: false,
            scopes: [],
            continue: false,
        },
    ],
    ['logout', 'Sign out', Logout, { status: 200, client: null }],
    [
        'no-access',
        'Ask for access',
        NoAccess,
        { status: 403, client: appT, pending: false, requestable: true },
    ],
    [
        'no-access',
        'Back to App T',
        NoAccess,
        { status: 403, client: appT, pending: false, requestable: false },
    ],
])(
    'on the %s page, %s once its answer no longer counts takes focus to the heading that says so',
    async (kind, pressed, page, shown) => {
        answering({
            [`POST /oauth/interactions/${kind}/${HANDLE}`]: [
                404,
                { message: 'Not Found' },
            ],
        });
        const mounted = await open(page, kind, shown);
        const control = mounted
            .findAll<HTMLElement>('button, a')
            .find((element) => element.text() === pressed)!;

        control.element.focus();
        await control.trigger('click');
        await flushPromises();

        expect(mounted.get('h1').text()).toBe('That didn’t work');
        expect(document.activeElement).toBe(mounted.get('h1').element);

        mounted.unmount();
    },
);

/**
 * A hold that began while the page was open refuses its answer, and
 * Keyring sends the person to the security page for it.
 */
test.each([
    [
        'consent',
        'Allow',
        Consent,
        {
            status: 200,
            client: appT,
            app: null,
            redirectHost: 't.test',
            loopback: false,
            scopes: [],
            continue: false,
        },
    ],
    [
        'no-access',
        'Ask for access',
        NoAccess,
        { status: 403, client: appT, pending: false, requestable: true },
    ],
    [
        'no-access',
        'Back to App T',
        NoAccess,
        { status: 403, client: appT, pending: false, requestable: false },
    ],
])(
    'on the %s page, %s from someone held for a new password goes to the security page, never saying the page expired',
    async (kind, pressed, page, shown) => {
        const held = {
            status: 'change-password',
            message: 'Choose a new password to carry on.',
            redirect: '/settings/security',
        };
        answering({
            [`POST /oauth/interactions/${kind}/${HANDLE}`]: [403, held],
        });
        const mounted = await open(page, kind, shown);

        await mounted
            .findAll<HTMLElement>('button, a')
            .find((element) => element.text() === pressed)!
            .trigger('click');
        await flushPromises();

        expect(wentTo()).toEqual([['/settings/security']]);
        expect(mounted.text()).not.toContain('This page has expired.');
        expect(mounted.text()).not.toContain(held.message);

        mounted.unmount();
    },
);

describe('the consent page', () => {
    const consent = {
        status: 200,
        client: appT,
        app: null,
        redirectHost: 't.test',
        loopback: false,
        scopes: [
            { name: 'openid', description: 'Sign you in', remembered: true },
            {
                name: 'email',
                description: 'See your email address',
                remembered: false,
            },
        ],
        continue: false,
    };

    test('asks to allow a third party, listing what it may do, and sends the browser back to the authorize request in full', async () => {
        const back = 'http://localhost:3000/oauth/authorize?client_id=t';
        answering({
            [`POST /oauth/interactions/consent/${HANDLE}`]: [
                200,
                { redirect: back },
            ],
        });
        const mounted = await open(Consent, 'consent', consent);

        expect(mounted.get('h1').text()).toBe('Allow App T?');
        expect(mounted.text()).toContain(
            'App T wants to sign you in with your Lanyard account. It will be able to:',
        );
        expect(
            mounted
                .findAll('[aria-label="What it will be able to do"] li')
                .map((item) => item.text().replace(/\s+/g, ' ')),
        ).toEqual(['Sign you in (allowed before)', 'See your email address']);
        expect(mounted.get('dl').text()).toContain('Sends you back to');
        expect(mounted.get('dl').text()).toContain('t.test');

        await mounted
            .findAll('button')
            .find((button) => button.text() === 'Allow')!
            .trigger('click');
        await flushPromises();

        expect(sent.at(-1)).toEqual({
            method: 'POST',
            url: `/oauth/interactions/consent/${HANDLE}`,
            body: { decision: 'allow' },
        });
        expect(wentTo()).toEqual([
            ['/oauth/authorize?client_id=t', { external: true }],
        ]);

        mounted.unmount();
    });

    test('a denial goes to the client’s site, as Lanyard says', async () => {
        const client = 'https://t.test/callback?error=access_denied&state=s';
        answering({
            [`POST /oauth/interactions/consent/${HANDLE}`]: [
                200,
                { redirect: client },
            ],
        });
        const mounted = await open(Consent, 'consent', consent);

        await mounted
            .findAll('button')
            .find((button) => button.text() === 'Deny')!
            .trigger('click');
        await flushPromises();

        expect(sent.at(-1)?.body).toEqual({ decision: 'deny' });
        expect(wentTo()).toEqual([[client, { external: true }]]);

        mounted.unmount();
    });

    test('a first-party app on this device asks to continue, warns it can’t be checked, and names its publisher', async () => {
        const mounted = await open(Consent, 'consent', {
            ...consent,
            client: { name: 'Desk', host: 'desk.example' },
            app: { name: 'Notes', host: null },
            loopback: true,
            continue: true,
        });

        expect(mounted.get('h1').text()).toBe('Continue to Desk?');
        expect(mounted.text()).toContain(
            'Desk is an app on this device. It asked to sign you in and use Notes for you.',
        );
        expect(
            mounted.find('[aria-label="What it will be able to do"]').exists(),
        ).toBe(false);
        expect(mounted.text()).toContain(
            'Lanyard can’t check that it is the app it says it is',
        );
        expect(mounted.get('dl').text()).toContain('Published by');
        expect(mounted.get('dl').text()).toContain('desk.example');
        expect(
            mounted.findAll('button').map((button) => button.text()),
        ).toContain('Continue to Desk');

        mounted.unmount();
    });

    test('an answer that no longer counts says the page has expired', async () => {
        answering({
            [`POST /oauth/interactions/consent/${HANDLE}`]: [
                404,
                { message: 'Not Found' },
            ],
        });
        const mounted = await open(Consent, 'consent', consent);

        await mounted
            .findAll('button')
            .find((button) => button.text() === 'Allow')!
            .trigger('click');
        await flushPromises();

        expect(mounted.get('h1').text()).toBe('That didn’t work');
        expect(wentTo()).toEqual([]);

        mounted.unmount();
    });
});

describe('the no-access page', () => {
    const noAccess = {
        status: 403,
        client: appT,
        pending: false,
        requestable: true,
    };

    test('asks for access with the reason, and a refused reason is shown by its field, kept as typed', async () => {
        answering({
            [`POST /oauth/interactions/no-access/${HANDLE}`]: [
                422,
                {
                    message: 'A reason …',
                    errors: {
                        reason: [
                            'A reason (reason) is text without control characters.',
                        ],
                    },
                },
            ],
        });
        const mounted = await open(NoAccess, 'no-access', noAccess);

        expect(mounted.get('h1').text()).toBe('You can’t use App T');
        expect(
            mounted.get('svg[aria-label="Not yours yet"]').attributes('role'),
        ).toBe('img');
        const input = mounted.get('input[name=reason]');
        expect(
            mounted.get(`label[for="${input.attributes('id')}"]`).text(),
        ).toBe('Why you need it (optional)');
        await input.setValue('I keep the books');
        await mounted.get('form').trigger('submit');
        await flushPromises();

        expect(sent.at(-1)).toEqual({
            method: 'POST',
            url: `/oauth/interactions/no-access/${HANDLE}`,
            body: { reason: 'I keep the books' },
        });
        expect(input.attributes('aria-invalid')).toBe('true');
        const described = input.attributes('aria-describedby')!.split(' ');
        expect(
            described.map((id) =>
                document.getElementById(id)?.textContent?.trim(),
            ),
        ).toContain('A reason (reason) is text without control characters.');
        expect((input.element as HTMLInputElement).value).toBe(
            'I keep the books',
        );
        expect(wentTo()).toEqual([]);

        mounted.unmount();
    });

    test('asked, goes back to the authorize request in full', async () => {
        answering({
            [`POST /oauth/interactions/no-access/${HANDLE}`]: [
                200,
                {
                    redirect:
                        'http://localhost:3000/oauth/authorize?client_id=t',
                },
            ],
        });
        const mounted = await open(NoAccess, 'no-access', noAccess);

        await mounted.get('form').trigger('submit');
        await flushPromises();

        expect(sent.at(-1)?.body).toEqual({ reason: '' });
        expect(wentTo()).toEqual([
            ['/oauth/authorize?client_id=t', { external: true }],
        ]);

        mounted.unmount();
    });

    test('its way back is a link that leaves to the client with Lanyard’s answer', async () => {
        const client = 'https://t.test/callback?error=access_denied&state=s';
        answering({
            [`POST /oauth/interactions/no-access/${HANDLE}`]: [
                200,
                { redirect: client },
            ],
        });
        const mounted = await open(NoAccess, 'no-access', {
            ...noAccess,
            requestable: false,
        });

        expect(mounted.find('form').exists()).toBe(false);
        const back = mounted
            .findAll('a')
            .find((link) => link.text() === 'Back to App T')!;
        expect(back.attributes('href')).toBe(
            `/interaction/no-access?handle=${HANDLE}`,
        );
        await back.trigger('click');
        await flushPromises();

        expect(sent.at(-1)?.body).toEqual({ decision: 'leave' });
        expect(wentTo()).toEqual([[client, { external: true }]]);

        mounted.unmount();
    });

    test('answers once: what is pressed again while the browser leaves sends nothing, and never says the page expired', async () => {
        const client = 'https://t.test/callback?error=access_denied&state=s';
        const post = `POST /oauth/interactions/no-access/${HANDLE}`;
        answering({ [post]: [200, { redirect: client }] });
        const mounted = await open(NoAccess, 'no-access', noAccess);
        const back = mounted
            .findAll('a')
            .find((link) => link.text() === 'Back to App T')!;

        await back.trigger('click');
        await back.trigger('click');
        await flushPromises();
        // The handle is used: an answer sent now would find it gone.
        answers[post] = [404, { message: 'Not Found' }];
        await back.trigger('click');
        await mounted.get('form').trigger('submit');
        await flushPromises();

        expect(sent.filter((request) => request.method === 'POST')).toEqual([
            { method: 'POST', url: post.slice(5), body: { decision: 'leave' } },
        ]);
        expect(mounted.get('h1').text()).toBe('You can’t use App T');
        expect(wentTo()).toEqual([[client, { external: true }]]);

        mounted.unmount();
    });

    test('says a request is pending and offers no form', async () => {
        const mounted = await open(NoAccess, 'no-access', {
            ...noAccess,
            pending: true,
        });

        expect(mounted.text()).toContain('Request pending');
        expect(mounted.find('form').exists()).toBe(false);
        expect(mounted.get('a[href="/dashboard"]').text()).toBe(
            'your apps page',
        );

        mounted.unmount();
    });
});

describe('the logout question', () => {
    test('says which app asked, and signing out goes where Lanyard says in full, this site’s start page included', async () => {
        answering({
            [`POST /oauth/interactions/logout/${HANDLE}`]: [
                200,
                { redirect: 'http://localhost:3000/' },
            ],
        });
        const mounted = await open(Logout, 'logout', {
            status: 200,
            client: { name: 'App A', host: null },
        });

        expect(mounted.get('h1').text()).toBe('Sign out?');
        expect(mounted.text()).toContain(
            'App A asked to sign you out of Lanyard.',
        );
        expect(mounted.get('a[href="/"]').text()).toBe('Stay signed in');

        await mounted
            .findAll('button')
            .find((button) => button.text() === 'Sign out')!
            .trigger('click');
        await flushPromises();

        expect(sent.at(-1)).toEqual({
            method: 'POST',
            url: `/oauth/interactions/logout/${HANDLE}`,
            body: {},
        });
        expect(wentTo()).toEqual([['/', { external: true }]]);

        mounted.unmount();
    });
});

describe('the error page', () => {
    test('says why, with the way to the start page', async () => {
        const mounted = await open(ErrorPage, 'error', {
            status: 429,
            reason: 'Too many requests for this metadata document: try again in 30 seconds.',
        });

        expect(mounted.get('h1').text()).toBe('That didn’t work');
        expect(mounted.text()).toContain('try again in 30 seconds.');
        expect(mounted.get('a[href="/"]').text()).toBe('Go to Lanyard');

        mounted.unmount();
    });
});
