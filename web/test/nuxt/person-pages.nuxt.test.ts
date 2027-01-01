import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { h } from 'vue';
import {
    go,
    takeCarryOn,
    takeSignInAlerts,
    takeStatus,
    usePageData,
} from '~/composables/api';
import Agents from '~/pages/agents.vue';
import Dashboard from '~/pages/dashboard.vue';
import Welcome from '~/pages/index.vue';
import Appearance from '~/pages/settings/appearance.vue';
import Profile from '~/pages/settings/profile.vue';
import Security from '~/pages/settings/security.vue';
import type { DashboardPage, SecurityPage, Session } from '~/types/api';
import { NuxtLayout } from '#components';
import App from '~/app.vue';
import { mountInApp } from './in-app';

const { navigateTo, createCredential } = vi.hoisted(() => ({
    navigateTo: vi.fn(),
    createCredential: vi.fn(),
}));
mockNuxtImport('navigateTo', () => navigateTo);
vi.mock('@entity/keyring/vue-headless', async (original) => ({
    ...(await original<typeof import('@entity/keyring/vue-headless')>()),
    createCredential,
}));

type Sent = { method: string; url: string; body: unknown };

const signedIn: Session = {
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

const dashboard: DashboardPage = {
    session: {
        signedInAt: new Date().toISOString(),
        factors: ['password', 'totp'],
        assurance: 'AAL2',
        lapsed: false,
    },
    yourApps: {
        open: [
            { clientId: 'wiki', name: 'Wiki', url: 'https://wiki.test/login' },
        ],
        requestable: [
            { clientId: 'payroll', name: 'Payroll', requestState: null },
        ],
    },
    connectedApps: [],
    demoSettings: {
        locator: null,
        breachCheck: { signIns: false },
        emailPreviews: false,
    },
};

const security: SecurityPage = {
    authenticators: [
        {
            id: 'app-1',
            factor: 'totp',
            name: 'Phone',
            createdAt: null,
            lastUsedAt: null,
            isDefault: true,
        },
    ],
    enrollable: ['passkey', 'totp', 'email-code', 'recovery'],
    devices: [],
    sessions: [
        {
            id: 'this',
            name: 'Firefox on Mac',
            ip: null,
            device: null,
            remembered: false,
            signedInAt: new Date().toISOString(),
            lastActiveAt: new Date().toISOString(),
            expiresAt: new Date().toISOString(),
            current: true,
            impersonated: false,
            impersonator: null,
        },
    ],
    activity: [],
    assurance: 'AAL2',
    hasSecondFactor: true,
    secondFactor: 'required',
    mustChangePassword: false,
};

let sent: Sent[] = [];
let answers: Record<string, [number, unknown] | [number, unknown][]> = {};

/** What the server answers, by method and path; a list answers in turn. */
function answering(given: typeof answers) {
    answers = { 'GET /api/session': [200, signedIn], ...given };
}

const wentTo = () => navigateTo.mock.calls.map(([to]) => to as string);
const toasts = () => useToast().toasts.value.map(({ title }) => title);
const sentTo = (method: string) =>
    sent.filter((request) => request.method === method).map(({ url }) => url);

beforeEach(() => {
    sent = [];
    answering({});
    navigateTo.mockReset();
    createCredential.mockReset();
    sessionStorage.clear();
    useToast().clear();
    useState('session').value = null;
    useState('flashed-status').value = null;
    useState('flashed-status-slug').value = null;
    useState('sign-in-alerts').value = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit) => {
            const method = init.method ?? 'GET';
            sent.push({
                method,
                url,
                body: init.body ? JSON.parse(init.body as string) : undefined,
            });
            const answer = answers[`${method} ${url}`] ?? [404, {}];
            const [status, body] = Array.isArray(answer[0])
                ? ((answer as [number, unknown][]).shift() ?? [404, {}])
                : (answer as [number, unknown]);

            return new Response(status === 204 ? null : JSON.stringify(body), {
                status,
                headers: { 'Content-Type': 'application/json' },
            });
        }),
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('a page’s own data', () => {
    test('comes from the same path under /api, query and all, and again on reload', async () => {
        await useRouter().push('/agents?client=wiki');
        answering({ 'GET /api/agents?client=wiki': [200, { agents: [] }] });

        const { data, reload } = await usePageData<{ agents: [] }>();
        await reload();

        expect(data.value).toEqual({ agents: [] });
        expect(sentTo('GET')).toEqual([
            '/api/agents?client=wiki',
            '/api/agents?client=wiki',
        ]);
    });

    test('is null once a refusal has taken the browser elsewhere', async () => {
        await useRouter().push('/dashboard');
        answering({
            'GET /api/dashboard': [
                403,
                {
                    status: 'enroll-first',
                    message: 'Add a second factor.',
                    redirect: '/settings/security',
                },
            ],
        });

        const { data, refused } = await usePageData();

        expect(data.value).toBeNull();
        expect(refused.value).toBeNull();
        expect(wentTo()).toEqual(['/settings/security']);
    });

    test('is refused, with its status, when a failure sends the browser nowhere', async () => {
        await useRouter().push('/dashboard');
        answering({
            'GET /api/dashboard': [
                [503, { message: 'Service Unavailable' }],
                [200, dashboard],
            ],
        });

        const { data, refused, reload } = await usePageData();

        expect(data.value).toBeNull();
        expect(refused.value).toBe(503);

        await reload();

        expect(data.value).toEqual(dashboard);
        expect(refused.value).toBeNull();
    });
});

describe('what a sign in brings', () => {
    test('its "was this you?" alerts, once', async () => {
        const alerts = [
            {
                type: 'second_factor_failed',
                factor: 'totp',
                at: '2026-12-19T11:00:00Z',
                ip: '203.0.113.7',
            },
        ];

        await go({
            page: null,
            redirect: '/oauth/authorize?client_id=a',
            status: 'authenticated',
            httpStatus: null,
            answer: { alerts },
        });

        expect(takeSignInAlerts()).toEqual(alerts);
        expect(takeSignInAlerts()).toEqual([]);
    });

    test('a fresh look at the session on the next page, since who is signed in changed', async () => {
        useState('session').value = { ...signedIn, user: null };

        await go({
            page: null,
            redirect: '/api/confirm',
            status: 'confirmed',
            httpStatus: null,
            answer: {},
        });

        expect(useState('session').value).toBeNull();
        expect((await useSession()).user?.name).toBe('Ada Lovelace');
    });

    test('the session and the data of the page it lands on, before the address moves', async () => {
        useState('session').value = { ...signedIn, user: null };
        answering({ 'GET /api/dashboard': [200, dashboard] });

        await go({
            page: null,
            redirect: `${location.origin}/dashboard`,
            status: 'authenticated',
            httpStatus: null,
            answer: {},
        });

        expect(sentTo('GET')).toEqual(['/api/session', '/api/dashboard']);
        expect(wentTo()).toEqual(['/dashboard']);

        const page = await mountInApp(() => h(Dashboard), '/dashboard');
        expect(sentTo('GET')).toHaveLength(2);
        expect(page.text()).toContain('Good');

        page.unmount();
    });

    test('nothing is asked ahead for a landing that isn’t one of the app’s pages', async () => {
        await go({
            page: null,
            redirect: '/oauth/authorize?client_id=a',
            status: 'authenticated',
            httpStatus: null,
            answer: {},
        });

        expect(sentTo('GET')).toEqual([]);
    });

    test('a status the session brought that no page has shown yet still reaches the next one', async () => {
        useState('session').value = {
            ...signedIn,
            user: null,
            status: 'signed-out',
            statusMessage: "You've been signed out. Please sign in again.",
        };

        await go({
            page: 'login',
            redirect: null,
            status: null,
            httpStatus: 401,
            answer: { message: 'Unauthenticated.' },
        });

        expect(await takeStatus()).toBe(
            "You've been signed out. Please sign in again.",
        );
    });
});

describe('a session that has just ended', () => {
    test('is a guest’s, with Keyring’s word for why, and the page it was on is kept for after signing in', async () => {
        await useRouter().push('/dashboard');
        answering({
            'GET /api/session': [
                [
                    401,
                    {
                        status: 'signed-out',
                        message:
                            "You've been signed out. Please sign in again.",
                        page: 'login',
                        redirect: '/api/login',
                    },
                ],
                [200, { ...signedIn, user: null }],
            ],
            'GET /api/dashboard': [401, { message: 'Unauthenticated.' }],
            'POST /api/session/intended': [204, null],
        });

        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        expect(sent.find(({ method }) => method === 'POST')?.body).toEqual({
            path: '/dashboard',
        });
        expect(wentTo()).toEqual(['/login']);
        expect(await takeStatus()).toBe(
            "You've been signed out. Please sign in again.",
        );

        page.unmount();
    });

    test('under a change keeps that page for after signing in: the page, once left, asks for nothing more', async () => {
        const router = useRouter();
        let leaving: Promise<unknown> = Promise.resolve();
        navigateTo.mockImplementation(
            (to: string) => (leaving = router.push(to)),
        );
        const agent = {
            clientId: 'https://agent.test/meta',
            name: 'Agent',
            host: 'agent.test',
            apps: ['Wiki'],
            scopes: ['Sign you in'],
            consentedAt: null,
            lastUsedAt: null,
        };
        answering({
            'GET /api/agents': [
                [200, { agents: [agent] }],
                [401, { message: 'Unauthenticated.' }],
            ],
            'POST /api/agents/revoke': [401, { message: 'Unauthenticated.' }],
            'POST /api/session/intended': [204, null],
        });
        const page = await mountInApp(() => h(Agents), '/agents');

        await page.get('button[aria-label="Revoke Agent"]').trigger('click');
        // The address moves once the sign-in page has loaded.
        await flushPromises();
        await leaving;
        await flushPromises();

        expect(
            sent
                .filter(({ url }) => url === '/api/session/intended')
                .map(({ body }) => body),
        ).toEqual([{ path: '/agents' }]);
        expect(sentTo('GET').filter((url) => url === '/api/agents')).toEqual([
            '/api/agents',
        ]);
        expect(wentTo()).toEqual(['/login']);

        page.unmount();
    });
});

describe('a failed answer from /api/session', () => {
    test('is asked again, and the session it answers then shows no status', async () => {
        answering({
            'GET /api/session': [
                [503, { message: 'Service Unavailable' }],
                [200, signedIn],
            ],
            'GET /api/dashboard': [200, dashboard],
        });

        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        expect(page.find('[role=status]').exists()).toBe(false);
        expect(page.get('h1').text()).toContain('Ada');

        page.unmount();
    });

    test('failing again, is a guest’s with nothing to say', async () => {
        answering({ 'GET /api/session': [500, { message: 'Server Error' }] });

        expect(await useSession()).toMatchObject({
            user: null,
            status: null,
            statusMessage: null,
        });
        expect(sentTo('GET')).toEqual(['/api/session', '/api/session']);
    });
});

describe('a status', () => {
    test('is only for the page it sends the browser to: one sent on at once loses it', async () => {
        await useRouter().push('/dashboard');
        await go({
            page: null,
            redirect: '/settings/security',
            status: 'enroll-first',
            httpStatus: 403,
            answer: { message: 'Set up another way to sign in first.' },
        });
        // The security page's own data: the address isn't verified yet.
        await go({
            page: null,
            redirect: '/email/verify',
            status: null,
            httpStatus: 403,
            answer: { message: 'Your email address is not verified.' },
        });

        expect(await takeStatus()).toBeNull();
    });
});

describe('someone sent to add a second factor', () => {
    const enrollFirst = {
        page: null,
        redirect: '/settings/security',
        status: 'enroll-first',
        httpStatus: 403,
        answer: { message: 'Add a second factor first.' },
    };

    test('carries on to the page they were on, once', async () => {
        await useRouter().push('/settings/profile?tab=email');

        await go(enrollFirst);

        expect(takeCarryOn()).toBe('/settings/profile?tab=email');
        expect(takeCarryOn()).toBeNull();
    });

    test('from the security page itself has nowhere to carry on to', async () => {
        await useRouter().push('/settings/security');

        await go(enrollFirst);

        expect(takeCarryOn()).toBeNull();
    });

    test('isn’t told why again on the security page, whose notice says it', async () => {
        await useRouter().push('/dashboard');
        await go(enrollFirst);

        expect(await takeStatus({ except: ['enroll-first'] })).toBeNull();
        expect(await takeStatus()).toBeNull();
    });
});

describe('the dashboard', () => {
    test('says when and how this session signed in, at its level', async () => {
        answering({ 'GET /api/dashboard': [200, dashboard] });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        const session = page.get('[aria-label="Your session"]');
        expect(session.get('h1').text()).toMatch(
            /^Good (morning|afternoon|evening), Ada$/,
        );
        expect(session.text()).toMatch(
            /Signed in at \d\d:\d\d with your password and authenticator app\s*Two factors \(AAL2\)/,
        );
        expect(session.text()).not.toContain('It’s been a while');

        page.unmount();
    });

    test('says so when the level it signed in at has lapsed', async () => {
        answering({
            'GET /api/dashboard': [
                200,
                {
                    ...dashboard,
                    session: {
                        ...dashboard.session,
                        assurance: 'AAL1',
                        lapsed: true,
                    },
                },
            ],
        });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        const session = page.get('[aria-label="Your session"]');
        expect(session.text()).toMatch(
            /with your password and authenticator app\s*One factor \(AAL1\)\s*It’s been a while, so that counts for less now\. Anything that needs more asks you to confirm it’s you again\./,
        );

        page.unmount();
    });

    test('shows the alerts the sign in brought, as an alert', async () => {
        useState('sign-in-alerts').value = [
            {
                type: 'second_factor_failed',
                factor: 'totp',
                at: new Date().toISOString(),
                ip: '203.0.113.7',
            },
        ];
        answering({ 'GET /api/dashboard': [200, dashboard] });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        const alert = page.get('[role=alert]');
        expect(alert.text()).toContain('Was this you?');
        expect(alert.text()).toContain(
            'Someone entered your password but failed the second step (203.0.113.7,',
        );

        page.unmount();
    });

    test('asks for access in JSON, then shows the list as it is now', async () => {
        const pending = {
            ...dashboard.yourApps.requestable[0]!,
            requestState: 'pending',
        };
        answering({
            'GET /api/dashboard': [
                [200, dashboard],
                [
                    200,
                    {
                        ...dashboard,
                        yourApps: {
                            ...dashboard.yourApps,
                            requestable: [pending],
                        },
                    },
                ],
            ],
            'POST /api/access-requests': [204, null],
        });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        await page
            .get('button[aria-label="Ask for access to Payroll"]')
            .trigger('click');
        await flushPromises();

        expect(sent.find(({ method }) => method === 'POST')?.body).toEqual({
            client_id: 'payroll',
        });
        expect(page.text()).toContain('Request pending');
        expect(page.text()).not.toContain('You can’t ask for that app now');

        page.unmount();
    });

    test('says so when asking is refused, in words for people', async () => {
        answering({
            'GET /api/dashboard': [200, dashboard],
            'POST /api/access-requests': [
                422,
                {
                    message:
                        'There is no app with that ID you can ask to use (client_id).',
                    errors: {
                        client_id: [
                            'There is no app with that ID you can ask to use (client_id).',
                        ],
                    },
                },
            ],
        });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        await page
            .get('button[aria-label="Ask for access to Payroll"]')
            .trigger('click');
        await flushPromises();

        expect(page.text()).toContain(
            'You can’t ask for that app now. The list above shows what you can open and ask for.',
        );
        expect(page.text()).not.toContain('(client_id)');

        page.unmount();
    });

    test('lists the apps to open, with nothing to say there are none', async () => {
        answering({ 'GET /api/dashboard': [200, dashboard] });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        const yourApps = page.get('section[aria-labelledby="your-apps"]');
        expect(yourApps.get('a').attributes('href')).toBe(
            'https://wiki.test/login',
        );
        expect(yourApps.find('p').exists()).toBe(false);

        page.unmount();
    });

    test.each([
        ['nothing to ask for', []],
        [
            'only one already asked for',
            [
                {
                    ...dashboard.yourApps.requestable[0]!,
                    requestState: 'pending',
                },
            ],
        ],
    ])(
        'says there are no apps to open yet, not to ask for one, with %s',
        async (_, requestable) => {
            answering({
                'GET /api/dashboard': [
                    200,
                    { ...dashboard, yourApps: { open: [], requestable } },
                ],
            });
            const page = await mountInApp(() => h(Dashboard), '/dashboard');

            expect(
                page.get('section[aria-labelledby="your-apps"] p').text(),
            ).toBe('No apps to open from here yet.');

            page.unmount();
        },
    );

    test('with no apps to open yet, says one can be asked for below where there is one to ask for', async () => {
        answering({
            'GET /api/dashboard': [
                200,
                {
                    ...dashboard,
                    yourApps: { ...dashboard.yourApps, open: [] },
                },
            ],
        });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        expect(page.get('section[aria-labelledby="your-apps"] p').text()).toBe(
            'No apps to open from here yet. You can ask for access to one below.',
        );

        page.unmount();
    });

    test('has things to try only where the demo runs', async () => {
        answering({
            'GET /api/dashboard': [200, { ...dashboard, demoSettings: null }],
        });
        const page = await mountInApp(() => h(Dashboard), '/dashboard');

        expect(page.find('[aria-label="Your session"]').exists()).toBe(true);
        expect(page.text()).not.toContain('Things to try');

        page.unmount();
    });
});

describe('your agents', () => {
    test('revokes one in JSON and says so when it’s gone already', async () => {
        const agent = {
            clientId: 'https://agent.test/meta',
            name: 'Agent',
            host: 'agent.test',
            apps: ['Wiki'],
            scopes: ['Sign you in'],
            consentedAt: null,
            lastUsedAt: null,
        };
        answering({
            'GET /api/agents': [200, { agents: [agent] }],
            'POST /api/agents/revoke': [
                422,
                { message: 'Nope.', errors: { client_id: ['Nope.'] } },
            ],
        });
        const page = await mountInApp(() => h(Agents), '/agents');

        await page.get('button[aria-label="Revoke Agent"]').trigger('click');
        await flushPromises();

        expect(sent.find(({ method }) => method === 'POST')?.body).toEqual({
            client_id: 'https://agent.test/meta',
        });
        expect(page.text()).toContain(
            'That agent isn’t on your list any more.',
        );

        page.unmount();
    });
});

describe('the profile page', () => {
    test('saves the name and the header shows it', async () => {
        answering({
            'GET /api/settings/profile': [
                200,
                { mustVerifyEmail: true, pendingEmail: null },
            ],
            'PATCH /api/settings/profile': [
                200,
                { message: 'Profile updated.' },
            ],
        });
        const page = await mountInApp(
            () => h(NuxtLayout, { name: 'person' }, () => h(Profile)),
            '/settings/profile',
        );

        await page.get('input[name=name]').setValue('Ada King');
        await page.get('form').trigger('submit');
        await flushPromises();

        expect(sent.find(({ method }) => method === 'PATCH')?.body).toEqual({
            name: 'Ada King',
        });
        expect(toasts()).toEqual(['Profile updated.']);
        expect(page.get('header').text()).toContain('Ada King');

        page.unmount();
    });

    test('a cancelled change that needs a recent check goes to the confirm page', async () => {
        answering({
            'GET /api/settings/profile': [
                200,
                {
                    mustVerifyEmail: true,
                    pendingEmail: {
                        email: 'new@example.test',
                        confirmed: false,
                        needsCurrentConfirmation: true,
                        expiresAt: '2026-12-20T12:00:00Z',
                    },
                },
            ],
            'DELETE /api/user/email': [
                423,
                { message: 'Confirm it’s you.', redirect: '/api/confirm' },
            ],
        });
        const page = await mountInApp(() => h(Profile), '/settings/profile');

        expect(page.text()).toContain(
            'Changing to new@example.test. Waiting for the new address to confirm. Your current address needs to confirm too.',
        );
        await page
            .findAll('button')
            .find((button) => button.text() === 'Cancel the change')!
            .trigger('click');
        await flushPromises();

        expect(wentTo()).toEqual(['/confirm']);

        page.unmount();
    });

    test('a cancelled change nothing can confirm says why, where the person is', async () => {
        answering({
            'GET /api/settings/profile': [
                200,
                {
                    mustVerifyEmail: true,
                    pendingEmail: {
                        email: 'new@example.test',
                        confirmed: false,
                        needsCurrentConfirmation: false,
                        expiresAt: '2026-12-20T12:00:00Z',
                    },
                },
            ],
            'DELETE /api/user/email': [
                403,
                {
                    status: 'cannot-confirm',
                    message: 'Nothing on your account can confirm this.',
                },
            ],
        });
        const page = await mountInApp(() => h(Profile), '/settings/profile');

        await page
            .findAll('button')
            .find((button) => button.text() === 'Cancel the change')!
            .trigger('click');
        await flushPromises();

        expect(wentTo()).toEqual([]);
        expect(page.text()).toContain(
            'Nothing on your account can confirm this.',
        );
        // Said as it appears: focus stays on the button, which says nothing.
        expect(
            page
                .findAll('[role=alert]')
                .map((alert) => alert.text())
                .filter((text) => text.includes('Nothing on your account')),
        ).toEqual(['Nothing on your account can confirm this.']);

        page.unmount();
    });

    test('the email address card says what a change takes', async () => {
        answering({
            'GET /api/settings/profile': [
                200,
                { mustVerifyEmail: true, pendingEmail: null },
            ],
        });
        const page = await mountInApp(() => h(Profile), '/settings/profile');

        expect(page.get('[aria-labelledby="email-address"] p').text()).toBe(
            'A change has to be confirmed from the new address, and the old one can undo it.',
        );

        page.unmount();
    });
});

describe('the security page', () => {
    test('says everyone needs a second factor, or an admin where the server makes it optional', async () => {
        const withoutOne = {
            ...security,
            authenticators: [],
            hasSecondFactor: false,
        };
        answering({
            'GET /api/settings/security': [
                [200, withoutOne],
                [200, { ...withoutOne, secondFactor: 'admin' }],
            ],
        });

        for (const who of [
            'Everyone here signs in with two factors.',
            'Anyone who may take an admin role here signs in with two factors.',
        ]) {
            const page = await mountInApp(
                () => h(Security),
                '/settings/security',
            );

            expect(page.get('[role=alert]').text()).toContain(
                'Add a second factor to carry on',
            );
            expect(page.get('[role=alert]').text()).toContain(who);
            expect(page.text()).not.toContain('Skip for now');

            page.unmount();
        }
    });

    test('where a second factor is optional, offers one to skip, and carries on where Keyring says or else to the page that sent them', async () => {
        const offered = {
            ...security,
            authenticators: [],
            hasSecondFactor: false,
            secondFactor: 'offered' as const,
        };
        const skipped = { ...offered, secondFactor: 'skipped' as const };
        sessionStorage.setItem('lanyard.carry-on', '/agents');
        answering({
            'GET /api/settings/security': [
                [200, offered],
                [200, skipped],
                [200, offered],
                [200, skipped],
            ],
            'POST /api/settings/security/skip-second-factor': [
                [200, { continue: 'http://localhost:3000/oidc/authorize?x' }],
                [200, {}],
            ],
        });

        for (const expected of [
            ['/oidc/authorize?x'],
            ['/oidc/authorize?x', '/agents'],
        ]) {
            const page = await mountInApp(
                () => h(Security),
                '/settings/security',
            );
            expect(page.get('[role=alert]').text()).toContain(
                'Add a second factor?',
            );
            expect(page.text()).not.toContain('to carry on');

            const skip = page
                .findAll('button')
                .find((button) => button.text() === 'Skip for now');
            await skip!.trigger('click');
            await flushPromises();

            expect(sentTo('POST')).toContain(
                '/api/settings/security/skip-second-factor',
            );
            expect(wentTo()).toEqual(expected);
            expect(page.text()).not.toContain('Add a second factor?');

            page.unmount();
        }
    });

    test('tells someone who went without a second factor, and was sent back to add one, why, and that adding it carries on', async () => {
        await useRouter().push('/dashboard');
        await go({
            page: null,
            redirect: '/settings/security',
            status: 'enroll-first',
            httpStatus: 403,
            answer: { message: 'Add a second factor first.' },
        });
        answering({
            'GET /api/settings/security': [
                200,
                {
                    ...security,
                    authenticators: [],
                    hasSecondFactor: false,
                    secondFactor: 'skipped',
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        expect(page.get('[role=alert]').text()).toContain(
            'Where you were going needs two factors.',
        );
        expect(toasts()).toEqual([]);
        expect(page.text()).not.toContain('Skip for now');

        page.unmount();
    });

    test('says so after a skip with nowhere to carry on to, and keeps focus on the page', async () => {
        const offered = {
            ...security,
            authenticators: [],
            hasSecondFactor: false,
            secondFactor: 'offered' as const,
        };
        answering({
            'GET /api/settings/security': [
                [200, offered],
                [200, { ...offered, secondFactor: 'skipped' as const }],
            ],
            'POST /api/settings/security/skip-second-factor': [
                200,
                { status: 'second-factor-skipped' },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        await page
            .findAll('button')
            .find((button) => button.text() === 'Skip for now')!
            .trigger('click');
        await flushPromises();

        expect(wentTo()).toEqual([]);
        expect(toasts()).toEqual([
            'You can add a second factor here whenever you like.',
        ]);
        expect(document.activeElement?.textContent).toBe('Security settings');

        page.unmount();
    });

    test('a refused skip stays, and the page says why: someone just given an admin role needs one', async () => {
        const offered = {
            ...security,
            authenticators: [],
            hasSecondFactor: false,
            secondFactor: 'offered' as const,
        };
        answering({
            'GET /api/settings/security': [
                [200, offered],
                [200, { ...offered, secondFactor: 'admin' as const }],
            ],
            'POST /api/settings/security/skip-second-factor': [
                403,
                {
                    message:
                        'Anyone who may take an admin role needs a second factor.',
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        await page
            .findAll('button')
            .find((button) => button.text() === 'Skip for now')!
            .trigger('click');
        await flushPromises();

        expect(wentTo()).toEqual([]);
        expect(page.get('[role=alert]').text()).toContain(
            'Anyone who may take an admin role here signs in with two factors.',
        );
        expect(page.text()).not.toContain('Skip for now');
        expect(document.activeElement?.textContent).toBe('Security settings');

        page.unmount();
    });

    test('says so when a skip fails and nothing changed, and offers it again', async () => {
        const offered = {
            ...security,
            authenticators: [],
            hasSecondFactor: false,
            secondFactor: 'offered' as const,
        };
        answering({
            'GET /api/settings/security': [
                [200, offered],
                [200, offered],
            ],
            'POST /api/settings/security/skip-second-factor': [500, {}],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        await page
            .findAll('button')
            .find((button) => button.text() === 'Skip for now')!
            .trigger('click');
        await flushPromises();

        expect(wentTo()).toEqual([]);
        // As every change on a person's page says a failure (useChanges().tell).
        expect(toasts()).toHaveLength(1);
        expect(page.text()).toContain('Skip for now');

        page.unmount();
    });

    test('tells someone who skipped why they’re back when the page loads in full, sent from an app', async () => {
        answering({
            'GET /api/session': [
                200,
                {
                    ...signedIn,
                    status: 'enroll-first',
                    statusMessage: 'Add a second factor first.',
                },
            ],
            'GET /api/settings/security': [
                200,
                {
                    ...security,
                    authenticators: [],
                    hasSecondFactor: false,
                    secondFactor: 'skipped',
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        expect(page.get('[role=alert]').text()).toContain(
            'Where you were going needs two factors.',
        );
        expect(toasts()).toEqual([]);

        page.unmount();
    });

    test('offers no skip while a new password comes first', async () => {
        answering({
            'GET /api/settings/security': [
                200,
                {
                    ...security,
                    authenticators: [],
                    hasSecondFactor: false,
                    secondFactor: 'offered',
                    mustChangePassword: true,
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        expect(page.text()).toContain('Choose a new password to carry on');
        expect(page.text()).not.toContain('Skip for now');

        page.unmount();
    });

    test('the log says what was done about something unusual as ours', async () => {
        answering({
            'GET /api/settings/security': [
                200,
                {
                    ...security,
                    activity: [
                        {
                            id: '1',
                            type: 'risk_step_up',
                            severity: 'warning',
                            factor: null,
                            meta: { reasons: ['A new country.'] },
                            device: null,
                            ip: null,
                            at: '2026-12-19T09:00:00+00:00',
                        },
                    ],
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        expect(
            page.get('[aria-labelledby="recent-activity"]').text(),
        ).toContain('Something looked unusual, so we asked for another step');

        page.unmount();
    });

    test('asks for the password before a first second factor, then begins again with it', async () => {
        answering({
            'GET /api/settings/security': [
                200,
                { ...security, authenticators: [], hasSecondFactor: false },
            ],
            'POST /api/user/authenticators/totp': [
                [
                    422,
                    {
                        message: 'Enter your password.',
                        errors: { password: ['Enter your password.'] },
                    },
                ],
                [200, { enrollment: { qr: '<svg></svg>', secret: 'ABCD' } }],
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        // The Add menu's Authenticator app.
        await page
            .findComponent({ name: 'SignInMethods' })
            .vm.$.setupState.add('totp');
        await flushPromises();

        expect(document.body.textContent).toContain('Enter your password');
        expect(toasts()).toEqual([]);

        const password = document.querySelector<HTMLInputElement>(
            '#password-to-add input[type=password]',
        )!;
        password.value = 'the password';
        password.dispatchEvent(new Event('input'));
        document
            .querySelector('#password-to-add')!
            .dispatchEvent(new Event('submit'));
        await flushPromises();

        expect(
            sent
                .filter(({ method }) => method === 'POST')
                .map(({ body }) => body),
        ).toEqual([{}, { password: 'the password' }]);
        expect(document.body.textContent).toContain('Add an authenticator app');

        page.unmount();
    });

    test('carries on where Keyring says once a method is added, or else to the page that sent them, once there’s a second factor', async () => {
        sessionStorage.setItem('lanyard.carry-on', '/agents');
        const withoutOne = { ...security, hasSecondFactor: false };
        answering({
            'GET /api/settings/security': [
                [200, withoutOne],
                [200, security],
                [200, withoutOne],
                [200, security],
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');
        const methods = page.findComponent({ name: 'SignInMethods' });

        methods.vm.$emit('added', 'https://app.test.example/nope');
        await flushPromises();
        // An emailed code is no second factor: nowhere to go yet.
        methods.vm.$emit('added', undefined);
        await flushPromises();
        expect(wentTo()).toEqual(['/']);

        methods.vm.$emit('added', undefined);
        await flushPromises();

        expect(wentTo()).toEqual(['/', '/agents']);

        page.unmount();
    });

    test('a dialog opened from Add gives focus back to Add as it closes', async () => {
        answering({
            'GET /api/settings/security': [
                200,
                { ...security, authenticators: [], hasSecondFactor: false },
            ],
            'POST /api/user/authenticators/totp': [
                [
                    422,
                    {
                        message: 'Enter your password.',
                        errors: { password: ['Enter your password.'] },
                    },
                ],
                [200, { enrollment: { qr: '<svg></svg>', secret: 'ABCD' } }],
                [200, { enrollment: { qr: '<svg></svg>', secret: 'ABCD' } }],
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');
        const add = page
            .findAll('button')
            .find((button) => button.text() === 'Add')!.element;
        const methods = page.findComponent({ name: 'SignInMethods' });
        const button = (name: string) =>
            [
                ...document.querySelectorAll<HTMLElement>(
                    '[role=dialog] button',
                ),
            ].find((button) => button.textContent?.trim() === name)!;

        // The Add menu's Authenticator app, then Cancel on the password.
        await methods.vm.$.setupState.add('totp');
        await flushPromises();
        button('Cancel').click();
        await flushPromises();

        expect(document.activeElement).toBe(add);

        // With the password, the code dialog, closed from its X.
        await methods.vm.$.setupState.add('totp', 'the password');
        await flushPromises();
        expect(document.activeElement?.id).toBe('enroll-code');
        document
            .querySelector<HTMLElement>('[role=dialog] [aria-label=Close]')!
            .click();
        await flushPromises();

        expect(document.activeElement).toBe(add);

        page.unmount();
    });

    test('a key’s ceremony begun from the password dialog gives focus back to Add once it ends', async () => {
        answering({
            'GET /api/settings/security': [
                200,
                { ...security, authenticators: [], hasSecondFactor: false },
            ],
            'POST /api/user/authenticators/passkey': [
                [
                    422,
                    {
                        message: 'Enter your password.',
                        errors: { password: ['Enter your password.'] },
                    },
                ],
                [
                    200,
                    {
                        enrollment: {
                            options: { challenge: 'abc', rp: { id: 'test' } },
                        },
                    },
                ],
            ],
        });
        let cancelCeremony = () => {};
        createCredential.mockReturnValue(
            new Promise((_, reject) => {
                cancelCeremony = () =>
                    reject(new DOMException('Cancelled.', 'NotAllowedError'));
            }),
        );
        const page = await mountInApp(() => h(Security), '/settings/security');
        const add = page
            .findAll('button')
            .find((button) => button.text() === 'Add')!.element;

        // The Add menu's Passkey, then the password.
        await page
            .findComponent({ name: 'SignInMethods' })
            .vm.$.setupState.add('passkey');
        await flushPromises();
        const password = document.querySelector<HTMLInputElement>(
            '#password-to-add input[type=password]',
        )!;
        password.value = 'the password';
        password.dispatchEvent(new Event('input'));
        document
            .querySelector('#password-to-add')!
            .dispatchEvent(new Event('submit'));
        await flushPromises();
        expect(document.querySelector('[role=dialog]')).toBeNull();

        cancelCeremony();
        await flushPromises();

        expect(document.activeElement).toBe(add);
        expect(toasts()).toEqual([]);

        page.unmount();
    });

    test('the dialog Remove opens gives focus back to that method’s Manage as it closes', async () => {
        answering({
            'GET /api/settings/security': [200, security],
            'DELETE /api/user/authenticators/app-1': [
                422,
                {
                    message: 'Enter your password.',
                    errors: { password: ['Enter your password.'] },
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');
        const manage = page
            .findAll('button')
            .find((button) => button.text() === 'Manage')!.element;

        // Manage's Remove.
        await page
            .findComponent({ name: 'SignInMethod' })
            .vm.$.setupState.remove();
        await flushPromises();
        expect(document.body.textContent).toContain(
            'Remove your last second factor?',
        );
        [...document.querySelectorAll<HTMLElement>('[role=dialog] button')]
            .find((button) => button.textContent?.trim() === 'Cancel')!
            .click();
        await flushPromises();

        expect(document.activeElement).toBe(manage);

        page.unmount();
    });

    test('a refused password to remove the last second factor is said as it appears beside the field', async () => {
        const tooShort =
            'Without a second factor your password needs at least 15 characters. Change it first, then remove this.';
        answering({
            'GET /api/settings/security': [200, security],
            'DELETE /api/user/authenticators/app-1': [
                422,
                {
                    message: tooShort,
                    errors: { password: [tooShort] },
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');
        const method = page.findComponent({ name: 'SignInMethod' });

        await method.vm.$.setupState.remove();
        await flushPromises();
        expect(document.querySelector('[role=dialog] [role=alert]')).toBeNull();

        await method.vm.$.setupState.remove('password');
        await flushPromises();

        expect(
            document.querySelector('[role=dialog] [role=alert]')?.textContent,
        ).toContain(tooShort);
        expect(toasts()).toEqual([]);

        page.unmount();
    });

    test('during a password hold offers only the password: no adding, managing, devices or sessions', async () => {
        const { devices: _devices, sessions: _sessions, ...held } = security;
        answering({
            'GET /api/settings/security': [
                200,
                { ...held, mustChangePassword: true },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        const buttons = page.findAll('button').map((button) => button.text());
        expect(buttons).not.toContain('Add');
        expect(buttons).not.toContain('Manage');
        expect(buttons).not.toContain('Change');
        expect(page.text()).not.toContain('Where you’re signed in');
        expect(page.find('input[name=current_password]').exists()).toBe(true);
        expect(page.get('[role=alert]').text()).toContain(
            'Choose a new password to carry on',
        );

        page.unmount();
    });

    test('ending this session loads the sign-in page in full', async () => {
        answering({
            'GET /api/settings/security': [200, security],
            'DELETE /api/user/sessions/this': [
                200,
                {
                    status: 'session-revoked',
                    message: 'That session has been signed out.',
                },
            ],
        });
        const page = await mountInApp(() => h(Security), '/settings/security');

        await page
            .findAll('button')
            .find((button) => button.text() === 'Sign out')!
            .trigger('click');
        await flushPromises();

        expect(navigateTo).toHaveBeenCalledWith('/login', { external: true });

        page.unmount();
    });
});

describe('a person’s own pages', () => {
    test.each([
        ['/dashboard', Dashboard],
        ['/agents', Agents],
        ['/settings/profile', Profile],
        ['/settings/security', Security],
        ['/settings/appearance', Appearance],
    ])(
        'say something went wrong when their data fails, never left blank (%s)',
        async (path, Page) => {
            answering({
                [`GET /api${path}`]: [503, { message: 'Service Unavailable' }],
            });

            const page = await mountInApp(() => h(Page), path);

            expect(page.get('h1').text()).toBe('Something went wrong');
            expect(page.text()).toContain('Try again in a moment.');
            expect(wentTo()).toEqual([]);

            page.unmount();
        },
    );

    test('say something went wrong when /api/session fails while their data comes, never left blank', async () => {
        answering({
            'GET /api/session': [500, { message: 'Server Error' }],
            'GET /api/settings/profile': [
                200,
                { mustVerifyEmail: true, pendingEmail: null },
            ],
        });

        const page = await mountInApp(() => h(Profile), '/settings/profile');

        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/session',
            '/api/settings/profile',
        ]);
        expect(page.get('h1').text()).toBe('Something went wrong');
        expect(wentTo()).toEqual([]);

        page.unmount();
    });

    test('load once on a full load, while the header fills in around them', async () => {
        answering({ 'GET /api/dashboard': [200, dashboard] });

        const app = await mountSuspended(App, {
            route: '/dashboard',
            attachTo: document.body,
        });
        await flushPromises();

        expect(sentTo('GET')).toEqual(['/api/session', '/api/dashboard']);
        expect(document.querySelector('header')?.textContent).toContain(
            'Ada Lovelace',
        );

        app.unmount();
    });

    test('keep their header from one to the next, and what’s focused in it', async () => {
        answering({
            'GET /api/settings/profile': [
                200,
                { mustVerifyEmail: true, pendingEmail: null },
            ],
            'GET /api/settings/appearance': [204, null],
        });
        const app = await mountSuspended(App, {
            route: '/settings/profile',
            attachTo: document.body,
        });
        const dark = () =>
            document.querySelector<HTMLButtonElement>(
                'header [aria-label="Dark"]',
            );
        const before = dark();
        before?.focus();

        await useRouter().push('/settings/appearance');
        await flushPromises();

        expect(document.querySelector('h1')?.textContent).toBe(
            'Appearance settings',
        );
        expect(before).not.toBeNull();
        expect(dark()).toBe(before);
        expect(document.activeElement).toBe(before);

        app.unmount();
    });

    test('leave focus to the page the person menu opens, never back on its button, which Escape gets', async () => {
        answering({
            'GET /api/dashboard': [200, dashboard],
            'GET /api/settings/profile': [
                200,
                { mustVerifyEmail: true, pendingEmail: null },
            ],
        });
        const app = await mountSuspended(App, {
            route: '/dashboard',
            attachTo: document.body,
        });
        await flushPromises();
        const menuButton = document.querySelector<HTMLButtonElement>(
            'header button[aria-haspopup=menu]',
        )!;
        const open = async () => {
            menuButton.focus();
            menuButton.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
            );
            await flushPromises();
        };
        // The menu gives focus back a moment after it has gone.
        const afterItCloses = async () => {
            await flushPromises();
            vi.runAllTimers();
            await flushPromises();
        };
        // Not requestAnimationFrame: the bar a loading page shows moves on
        // it while the page loads, so running every timer would never end.
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        await open();
        document.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );
        await afterItCloses();
        expect(document.activeElement).toBe(menuButton);

        await open();
        [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
            .find((item) => item.textContent?.trim() === 'Settings')!
            .click();
        await afterItCloses();

        expect(useRouter().currentRoute.value.path).toBe('/settings/profile');
        expect(document.activeElement).not.toBe(menuButton);

        app.unmount();
    });

    test('give focus back to the person menu’s button when Settings is chosen on Settings', async () => {
        answering({
            'GET /api/settings/profile': [
                200,
                { mustVerifyEmail: true, pendingEmail: null },
            ],
        });
        const app = await mountSuspended(App, {
            route: '/settings/profile',
            attachTo: document.body,
        });
        await flushPromises();
        const menuButton = document.querySelector<HTMLButtonElement>(
            'header button[aria-haspopup=menu]',
        )!;
        vi.useFakeTimers();

        menuButton.focus();
        menuButton.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
        );
        await flushPromises();
        [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
            .find((item) => item.textContent?.trim() === 'Settings')!
            .click();
        await flushPromises();
        vi.runAllTimers();
        await flushPromises();

        expect(useRouter().currentRoute.value.path).toBe('/settings/profile');
        expect(document.activeElement).toBe(menuButton);

        app.unmount();
    });
});

describe('the start page', () => {
    test('shows the demo accounts where there are any, with the secret in fours', async () => {
        useState('session').value = { ...signedIn, user: null };
        answering({
            'GET /api/': [
                200,
                {
                    demoAccounts: {
                        password: 'password',
                        totpSecret: 'ABCDEFGHIJKLMNOPQRST',
                        recoveryCode: 'abcd-efgh',
                        totpQr: '<svg data-qr></svg>',
                    },
                },
            ],
        });
        const page = await mountInApp(() => h(Welcome), '/');

        expect(page.text()).toContain('ABCD EFGH IJKL MNOP\nQRST');
        expect(
            page
                .find(
                    '[role=img][aria-label="QR code for the authenticator app secret"] svg[data-qr]',
                )
                .exists(),
        ).toBe(true);
        expect(page.findAll('a').map((link) => link.text())).toContain(
            'Log in',
        );
        expect(page.get('main h1').text()).toBe('Lanyard, running locally');
        expect(page.text()).toContain('Things to try');

        page.unmount();
    });

    test('is the organisation’s own where the demo doesn’t run, with nothing of the demo', async () => {
        useState('session').value = { ...signedIn, user: null, name: 'Acme' };
        answering({ 'GET /api/': [200, {}] });
        const page = await mountInApp(() => h(Welcome), '/');

        expect(page.get('main h1').text()).toBe('Acme');
        expect(page.get('main h1 + p').text()).toBe(
            'This is where you sign in to your organisation’s apps.',
        );
        expect(page.findAll('a').map((link) => link.text())).toContain(
            'Log in',
        );
        expect(page.text()).not.toContain('Lanyard docs');
        expect(page.text()).not.toMatch(/demo/i);
        expect(page.text()).not.toContain('Things to try');

        page.unmount();
    });
});
