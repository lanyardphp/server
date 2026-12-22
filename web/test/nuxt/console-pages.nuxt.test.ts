import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Mock } from 'vitest';
import App from '~/app.vue';
import type { AdminContext, AppPage, AppsPage, Session } from '~/types/api';

const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }));
mockNuxtImport('navigateTo', () => navigateTo);

// The app's page as it is, watched for the ref its secret waits in.
const useShownSecretMock = mockNuxtImport<
    typeof useShownSecret,
    Mock<typeof useShownSecret>
>('useShownSecret', (original) => vi.fn(original));
/** The secret waiting to be shown once: a module's ref, not useState(). */
const shownSecret = () => useShownSecretMock.mock.results.at(-1)?.value;

type Sent = { method: string; url: string; body: unknown };

const SECRET = 'sEcReT0123456789abcdefghijklmnopqrstuvwxyzABCDEF';

const signedIn: Session = {
    user: {
        name: 'Sam Okafor',
        email: 'sam@example.test',
        emailVerified: true,
    },
    name: 'Lanyard',
    now: '2026-12-19T12:00:00+00:00',
    status: null,
    statusMessage: null,
    replaceRecoveryCodes: false,
    demoLocation: null,
};

const context: AdminContext = {
    adminNav: [
        { title: 'Console', items: [{ title: 'Overview', href: '/admin' }] },
        {
            title: 'Directory',
            items: [{ title: 'People', href: '/admin/people' }],
        },
        { title: 'Apps', items: [{ title: 'Apps', href: '/admin/apps' }] },
    ],
    adminRoles: [
        {
            role: 'Owner',
            scope: null,
            activeUntil: '2026-12-19T13:00:00+00:00',
        },
    ],
    breakGlass: [],
};

const row = {
    id: 'payroll',
    name: 'Payroll',
    host: 'payroll.test',
    kind: 'Confidential',
    retired: false,
    retiredAt: null,
    minimumLevel: 'aal1',
    minimumRaised: false,
    access: 'Everyone',
    signals: 'None',
    lastSignInAt: null,
};

const payroll: AppPage = {
    tab: 'overview',
    app: {
        ...row,
        confidential: true,
        metadataDocument: false,
        redirectUris: ['https://payroll.test/callback'],
        postLogoutRedirectUris: [],
        backchannelLogoutUri: null,
        scopes: ['openid'],
        claims: [],
        sector: null,
        minAcr: null,
        initiateLoginUri: null,
        refreshTokens: false,
        firstParty: true,
        everyone: true,
        requestable: false,
        previousSecretUntil: null,
    },
    levels: ['aal1', 'aal2'],
    who: { groups: [], people: [] },
    groups: [],
    waiting: 0,
    stream: null,
    deliveries: [],
    activity: [],
    can: {
        changeSettings: true,
        manageAccess: true,
        makeFirstParty: true,
        rotateSecret: true,
        retire: true,
    },
};

const apps = (kind: string | null): AppsPage => ({
    agents: false,
    kind,
    counts: { all: 1, confidential: 1 },
    apps: kind === 'public' ? [] : [row],
    waiting: [],
    signingKey: null,
    canAddApp: true,
});

let sent: Sent[] = [];
let mounted: { unmount: () => void }[] = [];
let answers: Record<string, [number, unknown] | [number, unknown][]> = {};

/** What the server answers, by method and path; a list answers in turn. */
function answering(given: typeof answers) {
    answers = {
        'GET /api/session': [200, signedIn],
        'GET /api/admin/context': [200, context],
        ...given,
    };
}

const sentTo = (method: string) =>
    sent.filter((request) => request.method === method).map(({ url }) => url);
const text = () => document.body.textContent ?? '';
const heading = () => document.querySelector('h1')?.textContent?.trim();
/** How the bar along the top shows: '1' while the next page's data is on its way. */
const bar = () =>
    document.querySelector<HTMLElement>('.nuxt-loading-indicator')?.style
        .opacity;

beforeEach(() => {
    sent = [];
    answering({});
    navigateTo.mockReset();
    navigateTo.mockImplementation(
        (to: string, options?: { external?: boolean }) =>
            options?.external ? undefined : useRouter().push(to),
    );
    useState('session').value = null;
    useState('admin-context').value = null;
    const secret = shownSecret();
    if (secret) {
        secret.value = null;
    }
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

            return new Response(JSON.stringify(body), {
                status,
                headers: { 'Content-Type': 'application/json' },
            });
        }),
    );
});

afterEach(() => {
    mounted.forEach((app) => app.unmount());
    mounted = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

async function open(route: string) {
    const app = await mountSuspended(App, { route, attachTo: document.body });
    mounted.push(app);
    await flushPromises();

    return app;
}

/** Registers a confidential app from its form, as the console's admin does. */
async function register() {
    answering({
        'GET /api/admin/apps/new': [200, []],
        'POST /api/admin/apps': [
            201,
            {
                id: 'payroll',
                app: { id: 'payroll', name: 'Payroll' },
                secret: SECRET,
                created: true,
                previousSecretUntil: null,
            },
        ],
        'GET /api/admin/apps/payroll': [200, payroll],
    });
    await open('/admin/apps/new');
    const field = (label: string) =>
        [...document.querySelectorAll('label')]
            .find((element) => element.textContent?.trim() === label)
            ?.getAttribute('for');
    const input = (label: string) =>
        document.getElementById(field(label) ?? '') as HTMLInputElement;

    input('Name').value = 'Payroll';
    input('Name').dispatchEvent(new Event('input'));
    input('Redirect URIs').value = 'https://payroll.test/callback';
    input('Redirect URIs').dispatchEvent(new Event('input'));
    document
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(heading()).toBe('Payroll is registered'));
}

describe('an app’s secret, shown once', () => {
    test('is shown on the app’s page after registering, and kept nowhere but there', async () => {
        await register();

        expect(useRouter().currentRoute.value.fullPath).toBe(
            '/admin/apps/payroll',
        );
        expect(heading()).toBe('Payroll is registered');
        expect(text()).toContain(SECRET);
        expect(location.href).not.toContain(SECRET);
        expect(JSON.stringify(history.state)).not.toContain(SECRET);
        expect(
            JSON.stringify([
                Object.entries(sessionStorage),
                Object.entries(localStorage),
            ]),
        ).not.toContain(SECRET);
    });

    test('is kept out of Nuxt’s state, which a reload Nuxt makes after a deploy writes to sessionStorage', async () => {
        await register();

        expect(text()).toContain(SECRET);
        expect(JSON.stringify(useNuxtApp().payload.state)).not.toContain(
            SECRET,
        );
    });

    test('is gone once the tab is hidden (pagehide), for the back/forward cache', async () => {
        await register();
        expect(text()).toContain(SECRET);

        dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        await flushPromises();

        expect(text()).not.toContain(SECRET);
        expect(heading()).toBe('Payroll');
        expect(shownSecret()?.value).toBeNull();
    });

    test('is gone once the page moves on, and not there on coming back', async () => {
        answering({
            'GET /api/admin/apps/new': [200, []],
            'POST /api/admin/apps': [
                201,
                {
                    id: 'payroll',
                    app: { id: 'payroll', name: 'Payroll' },
                    secret: SECRET,
                    created: true,
                    previousSecretUntil: null,
                },
            ],
            'GET /api/admin/apps/payroll': [200, payroll],
            'GET /api/admin/apps': [200, apps(null)],
        });
        await register();
        expect(text()).toContain(SECRET);

        await useRouter().push('/admin/apps');
        await flushPromises();

        expect(shownSecret()?.value).toBeNull();
        expect(text()).not.toContain(SECRET);

        await useRouter().push('/admin/apps/payroll');
        await flushPromises();

        expect(heading()).toBe('Payroll');
        expect(text()).not.toContain(SECRET);
    });

    test('is gone once another of the app’s tabs opens', async () => {
        await register();
        answering({
            'GET /api/admin/apps/payroll?tab=activity': [
                200,
                { ...payroll, tab: 'activity' },
            ],
        });

        await useRouter().push('/admin/apps/payroll?tab=activity');
        await flushPromises();

        expect(shownSecret()?.value).toBeNull();
        expect(text()).not.toContain(SECRET);
    });
});

describe('the console', () => {
    test('asks for a page’s data, then its frame, and draws both', async () => {
        answering({ 'GET /api/admin/apps': [200, apps(null)] });

        await open('/admin/apps');

        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/admin/apps',
            '/api/admin/context',
        ]);
        expect(heading()).toBe('Apps');
        expect(document.querySelector('header')?.textContent).toContain(
            'Owner · until',
        );
    });

    test.each([
        ['/admin', '/api/admin'],
        ['/admin/activate', '/api/admin/activate'],
    ])(
        'draws the roles on %s from the frame, the one answer that holds them',
        async (route, data) => {
            answering({ [`GET ${data}`]: [200, []] });

            await open(route);

            expect(
                document.querySelector('ul[aria-label="Your admin roles"]')
                    ?.textContent,
            ).toContain('Owner');
        },
    );

    test('shows another page is on its way while its data takes more than a moment, until it comes', async () => {
        answering({ 'GET /api/admin/apps': [200, apps(null)] });
        await open('/admin/apps');
        const overview = Promise.withResolvers<Response>();
        const answer = globalThis.fetch;
        vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
            url === '/api/admin' ? overview.promise : answer(url, init),
        );
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        // Async, so promises settle between timers as in a browser.
        void useRouter().push('/admin');
        await vi.advanceTimersByTimeAsync(249);
        expect(bar()).toBe('0');

        await vi.advanceTimersByTimeAsync(1);
        expect(heading()).toBe('Apps');
        expect(bar()).toBe('1');

        overview.resolve(
            new Response('[]', {
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        // The page's own code may still be loading; the bar goes 500 ms
        // after the page comes.
        await vi.waitFor(() => expect(heading()).toBe('Overview'));
        await vi.advanceTimersByTimeAsync(500);
        expect(bar()).toBe('0');
    });

    test.each([
        {
            move: 'a filter',
            from: '/admin/apps',
            to: '/admin/apps?kind=public',
            page: apps(null),
            data: apps('public'),
            shown: 'No apps of this kind.',
        },
        {
            move: 'an app’s tab',
            from: '/admin/apps/payroll',
            to: '/admin/apps/payroll?tab=access',
            page: payroll,
            data: { ...payroll, tab: 'access' },
            shown: 'Who may use it',
        },
    ])(
        'shows $move is on its way while its data takes more than a moment, until it comes',
        async ({ from, to, page, data, shown }) => {
            answering({ [`GET /api${from}`]: [200, page] });
            await open(from);
            const held = Promise.withResolvers<Response>();
            const answer = globalThis.fetch;
            vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
                url === `/api${to}` ? held.promise : answer(url, init),
            );
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

            // Async, so promises settle between timers as in a browser. The
            // address changes a frame after the push (Nuxt lets the browser
            // paint first), and the bar waits its 250 ms from then.
            void useRouter().push(to);
            await vi.advanceTimersByTimeAsync(249);
            expect(bar()).toBe('0');

            await vi.advanceTimersByTimeAsync(51);
            expect(bar()).toBe('1');

            await vi.advanceTimersByTimeAsync(1700);
            expect(text()).not.toContain(shown);
            expect(bar()).toBe('1');

            held.resolve(
                new Response(JSON.stringify(data), {
                    headers: { 'Content-Type': 'application/json' },
                }),
            );
            await flushPromises();
            expect(text()).toContain(shown);
            await vi.advanceTimersByTimeAsync(500);
            expect(bar()).toBe('0');
        },
    );

    test('keeps the bar up until the tab opened last has its data, whatever answers first', async () => {
        answering({ 'GET /api/admin/apps/payroll': [200, payroll] });
        await open('/admin/apps/payroll');
        const access = Promise.withResolvers<Response>();
        const signIn = Promise.withResolvers<Response>();
        const answer = globalThis.fetch;
        vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
            if (url === '/api/admin/apps/payroll?tab=access') {
                return access.promise;
            }

            return url === '/api/admin/apps/payroll?tab=sign-in'
                ? signIn.promise
                : answer(url, init);
        });
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        void useRouter().push('/admin/apps/payroll?tab=access');
        await vi.advanceTimersByTimeAsync(100);
        void useRouter().push('/admin/apps/payroll?tab=sign-in');
        await vi.advanceTimersByTimeAsync(400);
        access.resolve(
            new Response(JSON.stringify({ ...payroll, tab: 'access' }), {
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        await vi.advanceTimersByTimeAsync(1000);
        expect(bar()).toBe('1');

        signIn.resolve(
            new Response(JSON.stringify({ ...payroll, tab: 'sign-in' }), {
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        await vi.advanceTimersByTimeAsync(500);
        expect(bar()).toBe('0');
    });

    test('loads a page Laravel still serves in full, and its own pages in place', async () => {
        answering({ 'GET /api/admin/apps': [200, apps(null)] });

        await open('/admin/apps');
        const link = (name: string) =>
            [
                ...document.querySelectorAll<HTMLAnchorElement>(
                    'nav[aria-label="Admin"] a',
                ),
            ].find((element) => element.textContent?.trim() === name);

        expect(link('People')?.getAttribute('href')).toBe('/admin/people');
        expect(link('People')?.hasAttribute('target')).toBe(false);
        link('People')?.click();
        await flushPromises();

        expect(useRouter().currentRoute.value.path).toBe('/admin/apps');
    });

    test('keeps a list and what’s focused in it when a filter opens, and asks for its data again', async () => {
        answering({
            'GET /api/admin/apps': [200, apps(null)],
            'GET /api/admin/apps?kind=public': [200, apps('public')],
        });
        await open('/admin/apps');
        const chip = [
            ...document.querySelectorAll<HTMLAnchorElement>(
                'nav[aria-label="Filter apps"] a',
            ),
        ].find((element) => element.textContent?.includes('Public'));
        chip?.focus();

        await useRouter().push('/admin/apps?kind=public');
        await flushPromises();

        expect(sentTo('GET')).toContain('/api/admin/apps?kind=public');
        expect(text()).toContain('No apps of this kind.');
        expect(document.activeElement).toBe(chip);
    });

    test('shows the tab the address names when the tab opened before it answers last', async () => {
        answering({
            'GET /api/admin/apps/payroll': [200, payroll],
            'GET /api/admin/apps/payroll?tab=sign-in': [
                200,
                { ...payroll, tab: 'sign-in' },
            ],
        });
        await open('/admin/apps/payroll');
        const access = Promise.withResolvers<Response>();
        const answer = globalThis.fetch;
        vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
            url === '/api/admin/apps/payroll?tab=access'
                ? access.promise
                : answer(url, init),
        );

        await useRouter().push('/admin/apps/payroll?tab=access');
        await useRouter().push('/admin/apps/payroll?tab=sign-in');
        await flushPromises();
        access.resolve(
            new Response(JSON.stringify({ ...payroll, tab: 'access' }), {
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        await flushPromises();

        expect(useRouter().currentRoute.value.fullPath).toBe(
            '/admin/apps/payroll?tab=sign-in',
        );
        expect(
            [
                ...document.querySelectorAll(
                    'nav[aria-label="Payroll sections"] [aria-current="page"]',
                ),
            ].map((tab) => tab.textContent?.trim()),
        ).toEqual(['Sign-in']);
        expect(text()).not.toContain('Who may use it');
    });

    test.each([
        ['/admin/apps/new', 403, 'You can’t open this page'],
        ['/admin/apps/gone', 404, 'Not found'],
        ['/admin', 500, 'Something went wrong'],
    ])(
        'titles %s, refused with a %i, by what it says in its place',
        async (route, status, title) => {
            answering({
                [`GET /api${route}`]: [status, { message: 'Refused' }],
            });

            await open(route);

            expect(heading()).toBe(title);
            await vi.waitFor(() =>
                expect(document.title).toBe(`${title} - Lanyard`),
            );
        },
    );

    test('says so where a page is refused, and sends someone with no role active to activate one', async () => {
        answering({
            'GET /api/admin/apps/new': [403, { message: 'Forbidden' }],
            'GET /api/admin/keys': [
                403,
                {
                    message: 'Activate an admin role first.',
                    reason: 'activate',
                    redirect: '/admin/activate',
                },
            ],
        });

        const refused = await open('/admin/apps/new');
        expect(heading()).toBe('You can’t open this page');
        refused.unmount();
        mounted = [];

        await open('/admin/keys');
        expect(navigateTo).toHaveBeenCalledWith('/admin/activate');
    });
});

describe('a console form', () => {
    /** Saves who may use Payroll from its Access tab, answered so. */
    async function saveAccess(status: number, body: unknown) {
        answering({
            'GET /api/admin/apps/payroll?tab=access': [
                200,
                { ...payroll, tab: 'access' },
            ],
            'PATCH /api/admin/apps/payroll/access': [status, body],
        });
        await open('/admin/apps/payroll?tab=access');
        const form = [...document.querySelectorAll('form')].find((element) =>
            element.textContent?.includes('Who may use Payroll'),
        )!;
        form.dispatchEvent(new Event('submit', { cancelable: true }));
        await flushPromises();

        return form;
    }

    test('refused for want of an active role goes to activate one, as a button’s refusal does', async () => {
        await saveAccess(403, {
            message: 'Activate an admin role first.',
            reason: 'activate',
            redirect: '/admin/activate',
        });

        expect(sentTo('PATCH')).toEqual(['/api/admin/apps/payroll/access']);
        expect(navigateTo).toHaveBeenCalledWith('/admin/activate');
    });

    test.each([
        [404, { message: '' }, 'Something went wrong.'],
        [429, { message: 'Too Many Attempts.' }, 'Too Many Attempts.'],
        [500, { message: 'Server Error' }, 'Server Error'],
    ])(
        'refused with a %i that names no field says why, where it was sent, and stays',
        async (status, body, said) => {
            const form = await saveAccess(status, body);

            expect(
                form.querySelector('[role="alert"]')?.textContent?.trim(),
            ).toBe(said);
            expect(navigateTo).not.toHaveBeenCalled();
        },
    );
});
