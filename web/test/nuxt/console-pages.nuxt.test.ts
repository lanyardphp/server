import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Mock } from 'vitest';
import App from '~/app.vue';
import type {
    ActivationPage,
    ActivityPage,
    AdminContext,
    AppPage,
    AppsPage,
    GroupPage,
    PeoplePage,
    PersonPage,
    ReportsPage,
    RequestCard,
    RequestsPage,
    ReviewItem,
    ReviewPage,
    ReviewsPage,
    RolesPage,
    Session,
} from '~/types/api';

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
        adminConsole: true,
    },
    name: 'Lanyard',
    now: '2026-12-19T12:00:00+00:00',
    status: null,
    statusMessage: null,
    replaceRecoveryCodes: false,
    demoLocation: null,
    demo: false,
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
            active: true,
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

const LINK =
    'https://lanyard.test/invitations/accept?email=a1b2c3&expires=1767225600&signature=0123456789abcdef';

const people = (given: Partial<PeoplePage> = {}): PeoplePage => ({
    search: '',
    people: [
        {
            id: '4',
            name: 'Dana Reyes',
            email: 'dana@example.test',
            groups: ['Staff'],
            factors: ['totp'],
        },
    ],
    more: false,
    canInvite: true,
    ...given,
});

/** Invites an address from People, as an owner does. */
async function invite() {
    answering({
        'GET /api/admin/people': [200, people()],
        'POST /api/admin/people/invite': [
            200,
            { email: 'new.hire@example.test', link: LINK, days: 7 },
        ],
        'GET /api/admin/groups': [200, { groups: [], canManage: true }],
    });
    await open('/admin/people');
    button('Invite person')?.click();
    await vi.waitFor(() =>
        expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
    );
    fill('invite-email', 'new.hire@example.test');
    document
        .querySelector('[role="dialog"] form')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() =>
        expect(heading()).toBe('An invitation for new.hire@example.test'),
    );
}

describe('an invitation link, shown once', () => {
    test('is shown on People after inviting, and kept nowhere but there', async () => {
        await invite();

        expect(sent.find(({ method }) => method === 'POST')).toEqual({
            method: 'POST',
            url: '/api/admin/people/invite',
            body: { email: 'new.hire@example.test' },
        });
        expect(useRouter().currentRoute.value.fullPath).toBe('/admin/people');
        expect(text()).toContain(LINK);
        expect(location.href).not.toContain('signature');
        expect(JSON.stringify(history.state)).not.toContain('signature');
        expect(
            JSON.stringify([
                Object.entries(sessionStorage),
                Object.entries(localStorage),
            ]),
        ).not.toContain('signature');
    });

    test('is gone once the tab is hidden (pagehide), for the back/forward cache', async () => {
        await invite();

        dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        await flushPromises();

        expect(text()).not.toContain(LINK);
        expect(heading()).toBe('People');
    });

    test('is gone once the page moves on, and not there on coming back', async () => {
        await invite();

        await useRouter().push('/admin/groups');
        await flushPromises();
        expect(text()).not.toContain(LINK);

        await useRouter().push('/admin/people');
        await flushPromises();

        expect(heading()).toBe('People');
        expect(text()).not.toContain(LINK);
    });

    test('is gone once People is searched', async () => {
        await invite();
        answering({
            'GET /api/admin/people?q=dana': [200, people({ search: 'dana' })],
        });

        await useRouter().push('/admin/people?q=dana');
        await flushPromises();

        expect(heading()).toBe('People');
        expect(text()).not.toContain(LINK);
    });

    test('"Done" shows People without it', async () => {
        await invite();

        [...document.querySelectorAll('a')]
            .find((link) => link.textContent?.trim() === 'Done')
            ?.click();
        await flushPromises();

        expect(heading()).toBe('People');
        expect(text()).not.toContain(LINK);
    });
});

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

    test.each([
        {
            standing: false,
            said: 'The admin roles you may take here, and until when each active one lasts.',
            unsaid: 'you hold',
        },
        {
            standing: true,
            said: 'The admin roles you hold here.',
            unsaid: 'may take',
        },
    ])(
        'Overview says whether its roles are taken for a while or held (standing: $standing)',
        async ({ standing, said, unsaid }) => {
            answering({ 'GET /api/admin': [200, { standing }] });

            await open('/admin');
            const main = document
                .querySelector('main')
                ?.textContent?.replace(/\s+/g, ' ');

            expect(main).toContain(said);
            expect(main).not.toContain(unsaid);
        },
    );

    test('lists each role as not active, active until its end, or active with no end when standing', async () => {
        answering({
            'GET /api/admin': [200, []],
            'GET /api/admin/context': [
                200,
                {
                    ...context,
                    adminRoles: [
                        ...context.adminRoles,
                        {
                            role: 'App admin',
                            scope: 'Payroll',
                            activeUntil: null,
                            active: false,
                        },
                        {
                            role: 'Access admin',
                            scope: 'Staff',
                            activeUntil: null,
                            active: true,
                        },
                    ],
                },
            ],
        });
        await open('/admin');
        const rows = [
            ...document.querySelectorAll(
                'ul[aria-label="Your admin roles"] li',
            ),
        ].map((row) => row.textContent?.replace(/\s+/g, ' ').trim());

        expect(rows).toHaveLength(3);
        expect(rows[0]).toContain('Active until');
        expect(rows[1]).toContain('Not active');
        expect(rows[2]).toBe('Access admin for StaffActive');
    });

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

    test('opens each page of the nav in place', async () => {
        answering({
            'GET /api/admin/apps': [200, apps(null)],
            'GET /api/admin/people': [200, people()],
        });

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
        await vi.waitFor(() => expect(heading()).toBe('People'));

        expect(useRouter().currentRoute.value.path).toBe('/admin/people');
        expect(navigateTo).not.toHaveBeenCalledWith(expect.anything(), {
            external: true,
        });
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

const waiting: RequestCard = {
    id: 7,
    appId: 'payroll',
    app: 'Payroll',
    person: 'Dana Reyes',
    email: 'dana@example.test',
    groups: ['Finance'],
    reason: 'Covering the December run',
    at: '2026-12-19T11:00:00+00:00',
    level: 'aal2',
    factors: ['totp'],
    decidedBy: null,
    decidedAt: null,
    until: null,
    canDecide: true,
};

const requests = (cards: RequestCard[]): RequestsPage => ({
    state: 'waiting',
    counts: { waiting: cards.length, approved: 0, declined: 0, ended: 0 },
    requests: cards,
    ending: [
        {
            personId: '4',
            person: 'Dana Reyes',
            email: 'dana@example.test',
            app: 'Wiki',
            appId: 'wiki',
            group: null,
            groupId: null,
            givenBy: 'Sam Okafor',
            why: 'Year-end close',
            until: '2026-12-24T10:00:00+00:00',
            canExtend: true,
        },
    ],
});

const activity = (given: Partial<ActivityPage> = {}): ActivityPage => ({
    kind: 'all',
    lines: [],
    before: null,
    sent: [],
    received: [],
    canExport: true,
    csrfToken: 'the-csrf-token',
    ...given,
});

const field = (id: string) =>
    document.getElementById(id) as HTMLInputElement | null;

function fill(id: string, value: string) {
    field(id)!.value = value;
    field(id)!.dispatchEvent(new Event('input'));
}

function button(name: string, within: ParentNode = document) {
    return [...within.querySelectorAll('button')].find(
        (element) => element.textContent?.trim() === name,
    );
}

describe('access requests', () => {
    test('an approval ends with the day chosen, says so and reads the page again', async () => {
        answering({
            'GET /api/admin/requests': [
                [200, requests([waiting])],
                [200, requests([])],
            ],
            'POST /api/admin/apps/payroll/requests/7/approve': [
                200,
                { message: 'Dana Reyes may use Payroll.' },
            ],
        });
        await open('/admin/requests');
        const card = document.querySelector(
            'article[aria-label="Dana Reyes asks for Payroll"]',
        )!;

        expect(card.textContent).toContain('Covering the December run');
        expect(card.textContent).toContain(
            'Payroll needs aal2, Dana has an authenticator app',
        );
        fill('until-7', '2026-12-24');
        card.querySelector('form')?.dispatchEvent(
            new Event('submit', { cancelable: true }),
        );
        await vi.waitFor(() =>
            expect(text()).toContain('No requests are waiting.'),
        );

        expect(sent.find(({ method }) => method === 'POST')).toEqual({
            method: 'POST',
            url: '/api/admin/apps/payroll/requests/7/approve',
            body: { until: new Date(2026, 11, 24, 23, 59, 59).toISOString() },
        });
        expect(text()).toContain('Dana Reyes may use Payroll.');
    });

    test('an end that doesn’t count is said beside its field', async () => {
        answering({
            'GET /api/admin/requests': [200, requests([waiting])],
            'POST /api/admin/apps/payroll/requests/7/approve': [
                422,
                {
                    message: 'The expiry has to be in the future.',
                    errors: { until: ['The expiry has to be in the future.'] },
                },
            ],
        });
        await open('/admin/requests');

        button('Approve')?.click();
        await vi.waitFor(() =>
            expect(field('until-7')?.getAttribute('aria-invalid')).toBe('true'),
        );

        const described = field('until-7')?.getAttribute('aria-describedby');
        expect(document.getElementById(described!)?.textContent).toContain(
            'The expiry has to be in the future.',
        );
    });

    test('a request the admin may not decide offers nothing to press, and says who decides', async () => {
        answering({
            'GET /api/admin/requests': [
                200,
                requests([{ ...waiting, canDecide: false }]),
            ],
        });
        await open('/admin/requests');
        const card = document.querySelector('article')!;

        expect(card.querySelectorAll('button')).toHaveLength(0);
        expect(card.textContent).toContain(
            'An access admin for Payroll decides this one.',
        );
    });

    test('Extend gives the access a new end, closes and reads the page again', async () => {
        answering({
            'GET /api/admin/requests': [
                [200, requests([])],
                [200, requests([])],
            ],
            'PATCH /api/admin/apps/wiki/people/4/until': [
                200,
                { message: 'Dana Reyes’s access to Wiki is extended.' },
            ],
        });
        await open('/admin/requests');

        button('Extend')?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        fill('extend-until', '2026-12-31');
        button('Extend', document.querySelector('[role="dialog"]')!)?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).toBeNull(),
        );

        expect(sent.find(({ method }) => method === 'PATCH')?.body).toEqual({
            until: new Date(2026, 11, 31, 23, 59, 59).toISOString(),
        });
        expect(
            sentTo('GET').filter((url) => url === '/api/admin/requests'),
        ).toHaveLength(2);
    });
});

describe('activity', () => {
    test('an owner exports with a plain form post to Laravel: the token, the chip’s kind and the format', async () => {
        answering({
            'GET /api/admin/activity?kind=access': [
                200,
                activity({ kind: 'access' }),
            ],
        });
        await open('/admin/activity?kind=access');
        const form = document.querySelector<HTMLFormElement>(
            'form[aria-label="Export"]',
        )!;

        expect(form.method).toBe('post');
        expect(form.getAttribute('action')).toBe('/api/admin/activity/export');
        expect(Object.fromEntries(new FormData(form))).toEqual({
            _token: 'the-csrf-token',
            kind: 'access',
        });
        expect(
            [...form.querySelectorAll('button')].map((element) => [
                element.type,
                element.name,
                element.value,
                element.textContent?.trim(),
            ]),
        ).toEqual([
            ['submit', 'format', 'csv', 'Export CSV'],
            ['submit', 'format', 'jsonl', 'Export JSON Lines'],
        ]);
    });

    test('nobody but an owner is offered the export', async () => {
        answering({
            'GET /api/admin/activity': [
                200,
                activity({ canExport: false, csrfToken: null }),
            ],
        });
        await open('/admin/activity');

        expect(heading()).toBe('Activity');
        expect(document.querySelector('form[aria-label="Export"]')).toBeNull();
    });

    test('the log reads one line a row, with a quiet line where a day ends', async () => {
        answering({
            'GET /api/admin/activity': [
                200,
                activity({
                    lines: [
                        {
                            id: 2,
                            at: '2026-12-19T10:02:00+00:00',
                            key: 'sign-in',
                            text: 'Signed in · Dana Reyes · Payroll',
                            wentWell: true,
                        },
                        {
                            id: 1,
                            at: '2026-12-17T09:00:00+00:00',
                            key: 'access',
                            text: 'Member added · Dana Reyes · Staff',
                            wentWell: false,
                        },
                    ],
                    before: 1,
                }),
            ],
        });
        await open('/admin/activity');
        const lines = [
            ...document.querySelectorAll(
                '[role="group"][aria-label="Activity, newest first"] li',
            ),
        ].map((line) =>
            [...line.children].map((part) => part.textContent?.trim()),
        );

        expect(lines.map((line) => line.slice(1))).toEqual([
            ['sign-in', 'Signed in · Dana Reyes · Payroll'],
            [
                '·',
                new Date('2026-12-17T09:00:00+00:00').toLocaleDateString([], {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                }),
            ],
            ['access', 'Member added · Dana Reyes · Staff'],
        ]);
        expect(
            [...document.querySelectorAll('a')]
                .find((link) => link.textContent?.trim() === 'Older →')
                ?.getAttribute('href'),
        ).toBe('/admin/activity?before=1');
    });
});

const dana = (given: Partial<PersonPage> = {}): PersonPage => ({
    person: {
        id: '4',
        name: 'Dana Reyes',
        email: 'dana@example.test',
        verified: true,
        joinedAt: '2026-11-27T10:00:00+00:00',
        disabledAt: null,
    },
    groups: [{ name: 'Staff', until: null }],
    assignments: [],
    grants: [],
    sessions: [
        {
            id: 'laptop',
            name: 'Firefox on macOS',
            ip: '203.0.113.9',
            device: null,
            remembered: false,
            signedInAt: '2026-12-19T09:00:00+00:00',
            lastActiveAt: '2026-12-19T11:00:00+00:00',
            expiresAt: '2026-12-19T13:00:00+00:00',
            current: false,
            impersonated: false,
            impersonator: null,
        },
    ],
    factors: [
        {
            factor: 'totp',
            name: null,
            createdAt: '2026-11-27T10:00:00+00:00',
            lastUsedAt: null,
        },
    ],
    log: [
        {
            id: '1',
            type: 'signed_in',
            severity: 'info',
            factor: null,
            meta: { factors: ['password', 'totp'] },
            device: null,
            ip: null,
            at: '2026-12-19T09:00:00+00:00',
        },
    ],
    failures: [],
    canEndSessions: true,
    canUnlock: true,
    canOffboard: true,
    ...given,
});

describe('people', () => {
    test('a person’s log reads as theirs, and ending a session sends it and reads the page again', async () => {
        answering({
            'GET /api/admin/people/4': [
                [200, dana()],
                [200, dana({ sessions: [] })],
            ],
            'DELETE /api/admin/people/4/sessions/laptop': [
                200,
                { message: 'Dana Reyes is signed out of that browser.' },
            ],
        });
        await open('/admin/people/4');
        const log = document.querySelector(
            '[aria-labelledby="recent-activity"]',
        );

        expect(log?.textContent).toContain('Security log');
        expect(log?.textContent).toContain('on Dana Reyes’s account');
        expect(log?.textContent).toContain(
            'With their password and authenticator app.',
        );

        button('End session on Firefox on macOS')?.click();
        await vi.waitFor(() =>
            expect(text()).toContain('Signed in nowhere right now.'),
        );

        expect(sentTo('DELETE')).toEqual([
            '/api/admin/people/4/sessions/laptop',
        ]);
        expect(text()).toContain('Dana Reyes is signed out of that browser.');
    });

    test('someone who can’t sign in may be offboarded again, which finishes what a failure left', async () => {
        answering({
            'GET /api/admin/people/4': [
                200,
                dana({
                    person: {
                        ...dana().person,
                        disabledAt: '2026-12-19T11:00:00+00:00',
                    },
                }),
            ],
            'POST /api/admin/people/4/offboard': [
                200,
                { message: 'Dana Reyes is offboarded and can’t sign in.' },
            ],
        });
        await open('/admin/people/4');

        expect(button('Let them sign in again…')).toBeDefined();
        expect(button('Offboard…')).toBeDefined();
        button('Offboard…')?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        fill('offboard-reason', 'Left the company');
        document
            .querySelector('[role="dialog"] form')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() =>
            expect(text()).toContain(
                'Dana Reyes is offboarded and can’t sign in.',
            ),
        );

        expect(sentTo('POST')).toEqual(['/api/admin/people/4/offboard']);
    });

    test('their failed sign-ins in a row show, and unlocking them sends it and reads the page again', async () => {
        answering({
            'GET /api/admin/people/4': [
                [
                    200,
                    dana({
                        failures: [
                            {
                                factor: 'password',
                                inARow: 5,
                                lastAt: '2026-12-19T11:58:00+00:00',
                                refused: false,
                            },
                        ],
                    }),
                ],
                [200, dana()],
            ],
            'POST /api/admin/people/4/unlock': [
                200,
                { message: 'Dana Reyes can sign in again.' },
            ],
        });
        await open('/admin/people/4');
        const unlocking = document.querySelector(
            '[aria-label="Unlock Dana Reyes"]',
        );

        expect(unlocking?.textContent).toContain('Password');
        expect(unlocking?.textContent).toContain('5 in a row');

        button('Unlock…', unlocking!)?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        button('Unlock Dana Reyes')?.click();
        await vi.waitFor(() =>
            expect(text()).toContain('No failed sign-ins in a row.'),
        );

        expect(sentTo('POST')).toEqual(['/api/admin/people/4/unlock']);
        expect(text()).toContain('Dana Reyes can sign in again.');
    });

    test('unlocking isn’t offered to whom it’s refused', async () => {
        answering({
            'GET /api/admin/people/4': [200, dana({ canUnlock: false })],
        });
        await open('/admin/people/4');

        expect(
            document.querySelector('[aria-label="Unlock Dana Reyes"]'),
        ).toBeNull();
    });

    test('resetting their sign-in methods asks why, sends it and reads the page again', async () => {
        answering({
            'GET /api/admin/people/4': [
                [200, dana({ canResetFactors: true })],
                [200, dana({ canResetFactors: true, factors: [] })],
            ],
            'POST /api/admin/people/4/factors/reset': [
                200,
                {
                    message:
                        'Dana Reyes’s sign-in methods are reset. They’re asked to add a second factor when they next sign in.',
                },
            ],
        });
        await open('/admin/people/4');
        const resetting = document.querySelector(
            '[aria-label="Reset Dana Reyes’s sign-in methods"]',
        );

        expect(text()).toContain('Authenticator app');
        button('Reset sign-in methods…', resetting!)?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        expect(
            document.querySelector('[role="dialog"]')?.textContent,
        ).toContain('Their password stays');
        fill('reset-factors-reason', 'Lost her phone');
        document
            .querySelector('[role="dialog"] form')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() =>
            expect(text()).toContain(
                'Dana Reyes’s sign-in methods are reset. They’re asked to add a second factor when they next sign in.',
            ),
        );

        expect(sentTo('POST')).toEqual(['/api/admin/people/4/factors/reset']);
        expect(sent.find((request) => request.method === 'POST')?.body).toEqual(
            { reason: 'Lost her phone' },
        );
        expect(text()).not.toContain('Authenticator app');
    });

    test('resetting sign-in methods isn’t offered to whom it’s refused', async () => {
        answering({
            'GET /api/admin/people/4': [200, dana()],
        });
        await open('/admin/people/4');

        expect(
            document.querySelector(
                '[aria-label="Reset Dana Reyes’s sign-in methods"]',
            ),
        ).toBeNull();
        expect(button('Reset sign-in methods…')).toBeUndefined();
    });

    test('a refused reason for offboarding is said beside its field', async () => {
        answering({
            'GET /api/admin/people/4': [200, dana()],
            'POST /api/admin/people/4/offboard': [
                422,
                {
                    message:
                        'The reason field must not be greater than 500 characters.',
                    errors: {
                        reason: [
                            'The reason field must not be greater than 500 characters.',
                        ],
                    },
                },
            ],
        });
        await open('/admin/people/4');

        button('Offboard…')?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        fill('offboard-reason', 'Left');
        document
            .querySelector('[role="dialog"] form')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() =>
            expect(field('offboard-reason')?.getAttribute('aria-invalid')).toBe(
                'true',
            ),
        );

        // Field's ids: its hint's and its error's.
        const described = field('offboard-reason')
            ?.getAttribute('aria-describedby')
            ?.split(' ')
            .map((id) => document.getElementById(id)?.textContent?.trim());
        expect(described).toHaveLength(2);
        expect(described).toContain('Kept in the audit log.');
        expect(described).toContainEqual(
            expect.stringContaining('must not be greater than 500 characters'),
        );
    });
});

const staff: GroupPage = {
    group: { id: 7, name: 'staff', displayName: 'Staff', minAcr: null },
    members: [],
    apps: [],
    canManage: true,
    canManageMembers: true,
    canChangeMinimum: true,
    levels: ['aal1', 'aal2'],
};

describe('groups', () => {
    test('a new group opens its page, which says so', async () => {
        answering({
            'GET /api/admin/groups': [200, { groups: [], canManage: true }],
            'POST /api/admin/groups': [
                201,
                { message: 'Staff is created.', id: 7 },
            ],
            'GET /api/admin/groups/7': [200, staff],
        });
        await open('/admin/groups');

        button('New group')?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        fill('new-display-name', 'Staff');
        fill('new-name', 'staff');
        document
            .querySelector('[role="dialog"] form')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() => expect(heading()).toBe('Staff'));

        expect(useRouter().currentRoute.value.path).toBe('/admin/groups/7');
        expect(sent.find(({ method }) => method === 'POST')?.body).toEqual({
            display_name: 'Staff',
            name: 'staff',
        });
        expect(text()).toContain('Staff is created.');
        expect(text()).toContain('Nobody is in Staff.');
    });

    test('a member is added until the end of the day chosen, and the page read again', async () => {
        answering({
            'GET /api/admin/groups/7': [
                [200, staff],
                [200, staff],
            ],
            'POST /api/admin/groups/7/members': [
                200,
                { message: 'Dana Reyes is in Staff.' },
            ],
        });
        await open('/admin/groups/7');

        fill('member-email', 'dana@example.test');
        fill('member-until', '2026-12-24');
        document
            .querySelector('form[aria-label="Add someone to Staff"]')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() =>
            expect(text()).toContain('Dana Reyes is in Staff.'),
        );

        expect(sent.find(({ method }) => method === 'POST')?.body).toEqual({
            email: 'dana@example.test',
            until: new Date(2026, 11, 24, 23, 59, 59).toISOString(),
        });
        expect(
            sentTo('GET').filter((url) => url === '/api/admin/groups/7'),
        ).toHaveLength(2);
    });
});

describe('apply now', () => {
    test.each([
        [
            'a group’s',
            '/admin/groups/7',
            { 'GET /api/admin/groups/7': [200, staff] },
            '/api/admin/groups/7/minimum',
        ],
        [
            'an app’s',
            '/admin/apps/payroll?tab=sign-in',
            {
                'GET /api/admin/apps/payroll?tab=sign-in': [
                    200,
                    { ...payroll, tab: 'sign-in' },
                ],
            },
            '/api/admin/apps/payroll/settings',
        ],
    ] as [string, string, typeof answers, string][])(
        'is offered on %s minimum only while it has one of its own, and never sent without one',
        async (_, route, page, saves) => {
            answering({
                ...page,
                [`PATCH ${saves}`]: [200, { message: 'Saved.' }],
            });
            await open(route);
            const choose = async (level: string) => {
                const select = field('min_acr') as unknown as HTMLSelectElement;
                select.value = level;
                select.dispatchEvent(new Event('change'));
                await flushPromises();
            };

            expect(field('apply_now')).toBeNull();
            await choose('aal2');
            field('apply_now')!.click();
            await flushPromises();
            expect(field('apply_now')?.getAttribute('aria-checked')).toBe(
                'true',
            );
            await choose('');
            expect(field('apply_now')).toBeNull();
            expect(text()).not.toContain('Apply now');

            field('min_acr')!
                .closest('form')!
                .dispatchEvent(new Event('submit', { cancelable: true }));
            await vi.waitFor(() => expect(sentTo('PATCH')).toEqual([saves]));

            expect(
                sent.find(({ method }) => method === 'PATCH')?.body,
            ).toMatchObject({
                min_acr: '',
                apply_now: false,
            });
        },
    );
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

/**
 * The console's dialogs and the group's name, each opened as an admin
 * does: where it is, what opens it and what it sends.
 */
const consoleFields: {
    name: string;
    route: string;
    page: typeof answers;
    opener: string | null;
    sends: string;
    id: string;
    input: string;
    label: string;
    description: string | null;
}[] = [
    {
        name: 'New group’s Display name',
        route: '/admin/groups',
        page: {
            'GET /api/admin/groups': [200, { groups: [], canManage: true }],
        },
        opener: 'New group',
        sends: 'POST /api/admin/groups',
        id: 'new-display-name',
        input: 'display_name',
        label: 'Display name',
        description: null,
    },
    {
        name: 'New group’s Name',
        route: '/admin/groups',
        page: {
            'GET /api/admin/groups': [200, { groups: [], canManage: true }],
        },
        opener: 'New group',
        sends: 'POST /api/admin/groups',
        id: 'new-name',
        input: 'name',
        label: 'Name',
        description:
            'What apps are sent in the groups claim: lowercase letters, digits, - and _. It never changes.',
    },
    {
        name: 'a group’s Display name',
        route: '/admin/groups/7',
        page: { 'GET /api/admin/groups/7': [200, staff] },
        opener: null,
        sends: 'PATCH /api/admin/groups/7',
        id: 'display_name',
        input: 'display_name',
        label: 'Display name',
        description: 'Apps are still sent staff in the groups claim.',
    },
    {
        name: 'Invite’s Work email',
        route: '/admin/people',
        page: { 'GET /api/admin/people': [200, people()] },
        opener: 'Invite person',
        sends: 'POST /api/admin/people/invite',
        id: 'invite-email',
        input: 'email',
        label: 'Work email',
        description: null,
    },
    {
        name: 'Offboard’s Reason',
        route: '/admin/people/4',
        page: { 'GET /api/admin/people/4': [200, dana()] },
        opener: 'Offboard…',
        sends: 'POST /api/admin/people/4/offboard',
        id: 'offboard-reason',
        input: 'reason',
        label: 'Reason',
        description: 'Kept in the audit log.',
    },
    {
        name: 'Reset sign-in methods’ Reason',
        route: '/admin/people/4',
        page: {
            'GET /api/admin/people/4': [200, dana({ canResetFactors: true })],
        },
        opener: 'Reset sign-in methods…',
        sends: 'POST /api/admin/people/4/factors/reset',
        id: 'reset-factors-reason',
        input: 'reason',
        label: 'Reason',
        description: 'Kept in the audit log.',
    },
    {
        name: 'Extend’s Until',
        route: '/admin/requests',
        page: { 'GET /api/admin/requests': [200, requests([])] },
        opener: 'Extend',
        sends: 'PATCH /api/admin/apps/wiki/people/4/until',
        id: 'extend-until',
        input: 'until',
        label: 'Until',
        description: null,
    },
];

describe('a console field', () => {
    test.each(consoleFields)(
        'lays out $name as Field does every field: its label, its hint, the field, then its error',
        async ({
            route,
            page,
            opener,
            sends,
            id,
            input,
            label,
            description,
        }) => {
            const error = `The ${input} field is not right.`;
            answering({
                ...page,
                [sends]: [
                    422,
                    { message: error, errors: { [input]: [error] } },
                ],
            });
            await open(route);
            if (opener) {
                button(opener)?.click();
            }
            await vi.waitFor(() => expect(field(id)).not.toBeNull());

            field(id)
                ?.closest('form')
                ?.dispatchEvent(new Event('submit', { cancelable: true }));
            await vi.waitFor(() =>
                expect(field(id)?.getAttribute('aria-invalid')).toBe('true'),
            );

            const described = field(id)!
                .getAttribute('aria-describedby')!
                .split(' ')
                .map((describer) => document.getElementById(describer)!);
            const says = description === null ? [error] : [description, error];
            expect(
                described.map((element) => element.textContent?.trim()),
            ).toEqual(expect.arrayContaining(says));
            expect(described).toHaveLength(says.length);
            const saying = (words: string | null) =>
                described.filter(
                    (element) => element.textContent?.trim() === words,
                );
            const hint = saying(description);
            const shown = saying(error)[0]!;
            const laidOut = [
                document.querySelector(`label[for="${id}"]`)!,
                ...hint,
                field(id)!,
                shown,
            ];
            expect(laidOut[0].textContent?.trim()).toBe(label);
            laidOut
                .slice(1)
                .forEach((element, index) =>
                    expect(
                        laidOut[index]!.compareDocumentPosition(element) &
                            Node.DOCUMENT_POSITION_FOLLOWING,
                    ).toBeTruthy(),
                );
            expect(shown.closest('[data-slot="error"]')).not.toBeNull();
        },
    );

    test.each<
        Pick<
            (typeof consoleFields)[number],
            'name' | 'route' | 'page' | 'opener' | 'sends' | 'id' | 'input'
        >
    >([
        ...consoleFields.filter(({ opener }) => opener !== null),
        {
            name: 'Make a new secret’s current secret',
            route: '/admin/apps/payroll',
            page: { 'GET /api/admin/apps/payroll': [200, payroll] },
            opener: 'Make a new secret…',
            sends: 'POST /api/admin/apps/payroll/secret',
            id: 'keep_previous_for',
            input: 'keep_previous_for',
        },
    ])(
        'says $name’s refusal as it appears, since its dialog stays open',
        async ({ route, page, opener, sends, id, input }) => {
            const error = `The ${input} field is not right.`;
            answering({
                ...page,
                [sends]: [
                    422,
                    { message: error, errors: { [input]: [error] } },
                ],
            });
            await open(route);
            button(opener!)?.click();
            await vi.waitFor(() =>
                expect(field(id)?.closest('[role="dialog"]')).not.toBeNull(),
            );
            const dialog = field(id)!.closest('[role="dialog"]')!;
            expect(dialog.querySelector('[role="alert"]')).toBeNull();

            field(id)
                ?.closest('form')
                ?.dispatchEvent(new Event('submit', { cancelable: true }));
            await vi.waitFor(() =>
                expect(field(id)?.getAttribute('aria-invalid')).toBe('true'),
            );

            expect(
                [...dialog.querySelectorAll('[role="alert"]')].map((alert) =>
                    alert.textContent?.trim(),
                ),
            ).toEqual([error]);
        },
    );
});

describe('a console dialog with a form', () => {
    test.each<{
        dialog: string;
        route: string;
        page: typeof answers;
        opener: string;
        first: string;
    }>([
        {
            dialog: 'Invite someone',
            route: '/admin/people',
            page: { 'GET /api/admin/people': [200, people()] },
            opener: 'Invite person',
            first: 'invite-email',
        },
        {
            dialog: 'New group',
            route: '/admin/groups',
            page: {
                'GET /api/admin/groups': [200, { groups: [], canManage: true }],
            },
            opener: 'New group',
            first: 'new-display-name',
        },
        {
            dialog: 'Offboard',
            route: '/admin/people/4',
            page: { 'GET /api/admin/people/4': [200, dana()] },
            opener: 'Offboard…',
            first: 'offboard-reason',
        },
        {
            dialog: 'Reset sign-in methods',
            route: '/admin/people/4',
            page: {
                'GET /api/admin/people/4': [
                    200,
                    dana({ canResetFactors: true }),
                ],
            },
            opener: 'Reset sign-in methods…',
            first: 'reset-factors-reason',
        },
        {
            dialog: 'Extend',
            route: '/admin/requests',
            page: { 'GET /api/admin/requests': [200, requests([])] },
            opener: 'Extend',
            first: 'extend-until',
        },
        {
            dialog: 'Make a new secret',
            route: '/admin/apps/payroll',
            page: { 'GET /api/admin/apps/payroll': [200, payroll] },
            opener: 'Make a new secret…',
            first: 'keep_previous_for',
        },
    ])(
        'opens $dialog with focus in its first field, not on Close',
        async ({ route, page, opener, first }) => {
            answering(page);
            await open(route);

            button(opener)?.click();
            await vi.waitFor(() =>
                expect(
                    document.querySelector('[role="dialog"]'),
                ).not.toBeNull(),
            );

            await vi.waitFor(() =>
                expect(document.activeElement?.id).toBe(first),
            );
        },
    );
});

const owner = {
    id: 1,
    role: 'Owner',
    label: 'Owner',
    scope: null,
    activeUntil: null,
    active: false,
};

const staffAdmin = {
    id: 4,
    role: 'Access admin',
    label: 'Access admin for Staff',
    scope: 'Staff',
    activeUntil: null,
    active: false,
};

const activation = (given: Partial<ActivationPage> = {}): ActivationPage => ({
    roles: [owner, staffAdmin],
    durations: [15, 60, 240],
    preselected: 60,
    ...given,
});

/** The frame with the roles as the activation page has them, and the nav once one is active. */
const frame = (roles: ActivationPage['roles']): AdminContext => ({
    ...context,
    adminNav: roles.some((role) => role.active) ? context.adminNav : [],
    adminRoles: roles.map(({ role, scope, activeUntil, active }) => ({
        role,
        scope,
        activeUntil,
        active,
    })),
});

const ownerUntil = {
    ...owner,
    activeUntil: '2026-12-19T13:00:00+00:00',
    active: true,
};

const options = (id: string) =>
    [...(field(id)?.querySelectorAll('option') ?? [])].map((option) =>
        option.textContent?.trim(),
    );

function choose(id: string, value: string) {
    field(id)!.value = value;
    field(id)!.dispatchEvent(new Event('change'));
}

const header = () => document.querySelector('header')?.textContent ?? '';

describe('activating an admin role', () => {
    test('offers each of their roles to choose and the durations, an hour first, and taking one sends it with the reason and shows it in the header', async () => {
        answering({
            'GET /api/admin/activate': [
                [200, activation()],
                [200, activation({ roles: [ownerUntil, staffAdmin] })],
            ],
            'GET /api/admin/context': [
                [200, frame([owner, staffAdmin])],
                [200, frame([ownerUntil, staffAdmin])],
            ],
            'POST /api/admin/activate': [200, { message: 'Owner is active.' }],
        });
        await open('/admin/activate');

        expect(options('activate-role')).toEqual([
            'Choose a role',
            'Owner',
            'Access admin for Staff',
        ]);
        expect(field('activate-role')?.value).toBe('');
        expect(options('activate-minutes')).toEqual([
            '15 minutes',
            '1 hour',
            '4 hours',
        ]);
        expect(field('activate-minutes')?.value).toBe('60');
        expect(field('activate-reason')?.required).toBe(true);
        expect(field('activate-reason')?.maxLength).toBe(500);
        expect(header()).not.toContain('· until');
        expect(button('End now')).toBeUndefined();

        choose('activate-role', '1');
        fill('activate-reason', 'Adding the payroll app');
        document
            .querySelector('form[aria-label="Activate a role"]')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() => expect(text()).toContain('Owner is active.'));

        expect(sent.find(({ method }) => method === 'POST')).toEqual({
            method: 'POST',
            url: '/api/admin/activate',
            body: {
                role: '1',
                minutes: '60',
                reason: 'Adding the payroll app',
            },
        });
        await vi.waitFor(() => expect(header()).toContain('Owner · until'));
        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/admin/activate',
            '/api/admin/context',
            '/api/admin/activate',
            '/api/admin/context',
        ]);
        expect(field('activate-reason')?.value).toBe('');
    });

    test('a role they may take alone is chosen already, and the longest allowed is offered as it is', async () => {
        answering({
            'GET /api/admin/activate': [
                200,
                activation({
                    roles: [owner],
                    durations: [15, 30],
                    preselected: 30,
                }),
            ],
            'GET /api/admin/context': [200, frame([owner])],
        });
        await open('/admin/activate');

        expect(options('activate-role')).toEqual(['Owner']);
        expect(field('activate-role')?.value).toBe('1');
        expect(options('activate-minutes')).toEqual([
            '15 minutes',
            '30 minutes',
        ]);
        expect(field('activate-minutes')?.value).toBe('30');
    });

    test('a refusal shows by its field and takes nothing', async () => {
        answering({
            'GET /api/admin/activate': [200, activation({ roles: [owner] })],
            'GET /api/admin/context': [200, frame([owner])],
            'POST /api/admin/activate': [
                422,
                {
                    message: 'Give a reason (reason).',
                    errors: { reason: ['Give a reason (reason).'] },
                },
            ],
        });
        await open('/admin/activate');

        fill('activate-reason', '   ');
        document
            .querySelector('form[aria-label="Activate a role"]')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() =>
            expect(text()).toContain('Give a reason (reason).'),
        );

        expect(field('activate-reason')?.getAttribute('aria-invalid')).toBe(
            'true',
        );
        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/admin/activate',
            '/api/admin/context',
        ]);
    });

    test('“End now” on an active role says what ending it does first, then ends it and reads the page and the frame again', async () => {
        answering({
            'GET /api/admin/activate': [
                [200, activation({ roles: [ownerUntil, staffAdmin] })],
                [200, activation()],
            ],
            'GET /api/admin/context': [
                [200, frame([ownerUntil, staffAdmin])],
                [200, frame([owner, staffAdmin])],
            ],
            'DELETE /api/admin/activate/1': [
                200,
                { message: 'Owner is no longer active.' },
            ],
        });
        await open('/admin/activate');
        const list = document.querySelector(
            'ul[aria-label="Your admin roles"]',
        )!;

        expect(
            [...list.querySelectorAll('button')].map((element) =>
                element.textContent?.trim(),
            ),
        ).toEqual(['End now']);
        button('End now', list)?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        const dialog = document.querySelector('[role="dialog"]')!;
        expect(dialog.textContent).toContain('End Owner now?');
        expect(dialog.textContent).toContain(
            'What Owner lets you do in the console stops now, and the console closes while none of your roles is active. Taking it again asks for a reason and a recent check again.',
        );
        expect(sentTo('DELETE')).toEqual([]);

        button('End Owner', dialog)?.click();
        await vi.waitFor(() =>
            expect(text()).toContain('Owner is no longer active.'),
        );

        expect(sentTo('DELETE')).toEqual(['/api/admin/activate/1']);
        await vi.waitFor(() => expect(header()).not.toContain('· until'));
        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/admin/activate',
            '/api/admin/context',
            '/api/admin/activate',
            '/api/admin/context',
        ]);
    });

    test('each active role’s “End now” is named by its role, so two read apart', async () => {
        const staffUntil = {
            ...staffAdmin,
            activeUntil: '2026-12-19T13:00:00+00:00',
            active: true,
        };
        answering({
            'GET /api/admin/activate': [
                200,
                activation({ roles: [ownerUntil, staffUntil] }),
            ],
            'GET /api/admin/context': [200, frame([ownerUntil, staffUntil])],
        });
        await open('/admin/activate');

        expect(
            [
                ...document.querySelectorAll(
                    'ul[aria-label="Your admin roles"] button',
                ),
            ].map((element) => element.getAttribute('aria-label')),
        ).toEqual(['End now, Owner', 'End now, Access admin for Staff']);
    });

    test('of two roles with the same name, only the active one has “End now”, and it ends that one', async () => {
        const staffApp = {
            id: 7,
            role: 'Access admin',
            label: 'Access admin for Staff',
            scope: 'Staff',
            activeUntil: '2026-12-19T13:00:00+00:00',
            active: true,
        };
        answering({
            'GET /api/admin/activate': [
                [200, activation({ roles: [staffAdmin, staffApp] })],
                [
                    200,
                    activation({
                        roles: [
                            staffAdmin,
                            { ...staffApp, activeUntil: null, active: false },
                        ],
                    }),
                ],
            ],
            'GET /api/admin/context': [
                [200, frame([staffAdmin, staffApp])],
                [
                    200,
                    frame([
                        staffAdmin,
                        { ...staffApp, activeUntil: null, active: false },
                    ]),
                ],
            ],
            'DELETE /api/admin/activate/7': [
                200,
                { message: 'Access admin for Staff is no longer active.' },
            ],
        });
        await open('/admin/activate');
        const rows = [
            ...document.querySelectorAll(
                'ul[aria-label="Your admin roles"] li',
            ),
        ].map((row) => row.textContent?.replace(/\s+/g, ' ').trim());

        expect(rows).toHaveLength(2);
        expect(rows[0]).toContain('Not active');
        expect(rows[0]).not.toContain('End now');
        expect(rows[1]).toContain('Active until');
        expect(rows[1]).toContain('End now');

        button(
            'End now',
            document.querySelector('ul[aria-label="Your admin roles"]')!,
        )?.click();
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );
        button(
            'End Access admin for Staff',
            document.querySelector('[role="dialog"]')!,
        )?.click();
        await vi.waitFor(() =>
            expect(text()).toContain(
                'Access admin for Staff is no longer active.',
            ),
        );

        expect(sentTo('DELETE')).toEqual(['/api/admin/activate/7']);
    });
});

const danaRole = {
    id: 7,
    personId: '4',
    person: 'Dana Reyes',
    email: 'dana@example.test',
    role: 'Access admin',
    scope: 'Staff',
    activeUntil: '2026-12-19T13:00:00+00:00',
    active: true,
    canChange: true,
};

const roles = (given: Partial<RolesPage> = {}): RolesPage => ({
    roles: [
        danaRole,
        {
            id: 1,
            personId: '1',
            person: 'Sam Okafor',
            email: 'sam@example.test',
            role: 'Owner',
            scope: null,
            activeUntil: '2026-12-19T13:00:00+00:00',
            active: true,
            canChange: false,
        },
    ],
    groups: [{ name: 'staff', displayName: 'Staff' }],
    apps: [{ id: 'payroll', name: 'Payroll' }],
    standing: false,
    ...given,
});

describe('admin roles', () => {
    test('a grant names the person, the role and what it covers, an owner everything and only an access admin a group, and reads the page again', async () => {
        answering({
            'GET /api/admin/roles': [200, roles()],
            'POST /api/admin/roles': [
                200,
                { message: 'Dana Reyes may take Access admin for Staff.' },
            ],
        });
        await open('/admin/roles');

        expect(heading()).toBe('Admin roles');
        expect(options('grant-role')).toEqual([
            'Choose a role',
            'Access admin',
            'App admin',
            'Owner',
        ]);
        expect(field('grant-role')?.value).toBe('');
        expect(options('grant-scope')).toEqual(['Everything']);

        choose('grant-role', 'access-admin');
        await flushPromises();
        expect(options('grant-scope')).toEqual([
            'Everything',
            'Staff',
            'Payroll',
        ]);
        choose('grant-scope', 'group:staff');
        await flushPromises();

        choose('grant-role', 'app-admin');
        await flushPromises();
        expect(options('grant-scope')).toEqual(['Everything', 'Payroll']);
        // A group an app admin can't cover goes back to everything.
        expect(field('grant-scope')?.value).toBe('everything');

        choose('grant-role', 'owner');
        await flushPromises();
        expect(options('grant-scope')).toEqual(['Everything']);

        choose('grant-role', 'access-admin');
        await flushPromises();
        choose('grant-scope', 'group:staff');
        fill('grant-person', 'dana@example.test');
        document
            .querySelector('form[aria-label="Grant a role"]')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() =>
            expect(text()).toContain(
                'Dana Reyes may take Access admin for Staff.',
            ),
        );

        expect(sent.find(({ method }) => method === 'POST')).toEqual({
            method: 'POST',
            url: '/api/admin/roles',
            body: {
                person: 'dana@example.test',
                role: 'access-admin',
                scope: 'group:staff',
            },
        });
        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/admin/roles',
            '/api/admin/context',
            '/api/admin/roles',
        ]);
        expect(field('grant-person')?.value).toBe('');
    });

    test('a refusal shows by its field', async () => {
        answering({
            'GET /api/admin/roles': [200, roles()],
            'POST /api/admin/roles': [
                422,
                {
                    message: 'There is no group "staff" (scope).',
                    errors: { scope: ['There is no group "staff" (scope).'] },
                },
            ],
        });
        await open('/admin/roles');

        choose('grant-role', 'access-admin');
        await flushPromises();
        choose('grant-scope', 'group:staff');
        fill('grant-person', 'dana@example.test');
        document
            .querySelector('form[aria-label="Grant a role"]')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));

        await vi.waitFor(() =>
            expect(
                document.getElementById('grant-scope-error')?.textContent,
            ).toContain('There is no group "staff" (scope).'),
        );
        expect(field('grant-scope')?.getAttribute('aria-invalid')).toBe('true');
    });

    test('each role is listed with what it covers and its end, and nobody is offered to change their own', async () => {
        answering({
            'GET /api/admin/roles': [
                200,
                roles({
                    roles: [
                        { ...danaRole, activeUntil: null, active: false },
                        ...roles().roles.slice(1),
                    ],
                }),
            ],
        });
        await open('/admin/roles');
        const rows = [
            ...document.querySelectorAll('[aria-label="Admin roles"] tbody tr'),
        ].map((row) => row.textContent?.replace(/\s+/g, ' ').trim());

        expect(rows).toHaveLength(2);
        expect(rows[0]).toContain('Dana Reyes');
        expect(rows[0]).toContain('Access admin');
        expect(rows[0]).toContain('Staff');
        expect(rows[0]).toContain('Not active');
        expect(rows[0]).toContain('Revoke…');
        expect(rows[0]).not.toContain('End now…');
        expect(rows[1]).toContain('Sam Okafor');
        expect(rows[1]).toContain('Everything');
        expect(rows[1]).toContain('Active until');
        expect(rows[1]).not.toContain('Revoke…');
        expect(rows[1]).not.toContain('End now…');
        const main = document.querySelector('main')?.textContent;
        expect(main).toContain('Nobody holds one all the time');
        expect(main).toContain('They take it on the activation page');
        expect(main?.replace(/\s+/g, ' ')).toContain(
            'Whatever it’s over, a role reads all of the console but who may take an admin role: everyone’s page, with their sessions and security log, the reports and Activity.',
        );
    });

    test('with standing roles each grant is listed as active with no end, and the page says a grant is the role', async () => {
        answering({
            'GET /api/admin/roles': [
                200,
                roles({
                    roles: roles().roles.map((role) => ({
                        ...role,
                        activeUntil: null,
                        active: true,
                    })),
                    standing: true,
                }),
            ],
        });
        await open('/admin/roles');
        const rows = [
            ...document.querySelectorAll('[aria-label="Admin roles"] tbody tr'),
        ].map((row) => row.textContent?.replace(/\s+/g, ' ').trim());
        const main = document
            .querySelector('main')
            ?.textContent?.replace(/\s+/g, ' ');

        expect(rows[0]).toContain('Active');
        expect(rows[0]).not.toContain('Active until');
        expect(rows[0]).not.toContain('Not active');
        expect(rows[0]).not.toContain('End now…');
        expect(main).toContain('each holds theirs until it’s revoked.');
        expect(main).toContain('They hold it at once, until it’s revoked.');
        expect(main).not.toContain('activation page');
        expect(main).toContain(
            'Whatever it’s over, a role reads all of the console but who may take an admin role: everyone’s page, with their sessions and security log, the reports and Activity.',
        );

        // Dana's row's first button: with no end, there's no "End now".
        document
            .querySelector<HTMLButtonElement>(
                '[aria-label="Admin roles"] tbody tr button',
            )
            ?.click();
        await vi.waitFor(() =>
            expect(
                document.querySelector('[role="dialog"]')?.textContent,
            ).toContain(
                'What it lets them do in the console stops now. Only a new grant gives it back.',
            ),
        );
    });

    test('each row’s buttons are named by the person and the role, so two roles of one person read apart', async () => {
        answering({
            'GET /api/admin/roles': [
                200,
                roles({
                    roles: [
                        danaRole,
                        {
                            ...danaRole,
                            id: 8,
                            role: 'App admin',
                            scope: 'Payroll',
                        },
                    ],
                }),
            ],
        });
        await open('/admin/roles');

        expect(
            [
                ...document.querySelectorAll(
                    '[aria-label="Admin roles"] tbody tr button',
                ),
            ].map((element) =>
                element.textContent?.replace(/\s+/g, ' ').trim(),
            ),
        ).toEqual([
            'End now… Dana Reyes’s Access admin for Staff',
            'Revoke… Dana Reyes’s Access admin for Staff',
            'End now… Dana Reyes’s App admin for Payroll',
            'Revoke… Dana Reyes’s App admin for Payroll',
        ]);
    });

    test('“End now” and “Revoke” on someone’s role say what they do first, then send it and read the page again', async () => {
        answering({
            'GET /api/admin/roles': [200, roles()],
            'POST /api/admin/roles/7/end': [
                200,
                {
                    message:
                        'Access admin for Staff is no longer active for Dana Reyes.',
                },
            ],
            'DELETE /api/admin/roles/7': [
                200,
                {
                    message:
                        'Dana Reyes may no longer take Access admin for Staff.',
                },
            ],
        });
        await open('/admin/roles');
        const dialog = async () => {
            await vi.waitFor(() =>
                expect(
                    document.querySelector('[role="dialog"]'),
                ).not.toBeNull(),
            );

            return document.querySelector('[role="dialog"]')!;
        };
        /** Dana's row's button, whose name ends with hers for a screen reader. */
        const danas = (name: string) =>
            [
                ...document.querySelectorAll(
                    '[aria-label="Admin roles"] tbody tr button',
                ),
            ].find((element) =>
                element.textContent?.trim().startsWith(name),
            ) as HTMLButtonElement | undefined;

        danas('End now…')?.click();
        const ending = await dialog();
        expect(ending.textContent).toContain(
            'End Access admin for Staff for Dana Reyes?',
        );
        expect(ending.textContent).toContain(
            'What it lets them do in the console stops now. They may take it again, with a reason.',
        );
        expect(sent.filter(({ method }) => method !== 'GET')).toEqual([]);
        button('End Access admin for Staff', ending)?.click();
        await vi.waitFor(() =>
            expect(text()).toContain(
                'Access admin for Staff is no longer active for Dana Reyes.',
            ),
        );
        expect(sentTo('POST')).toEqual(['/api/admin/roles/7/end']);
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).toBeNull(),
        );

        danas('Revoke…')?.click();
        const revoking = await dialog();
        expect(revoking.textContent).toContain(
            'Revoke Access admin for Staff from Dana Reyes?',
        );
        expect(revoking.textContent).toContain(
            'They may no longer take it, and it ends now if it’s active.',
        );
        button('Revoke role', revoking)?.click();
        await vi.waitFor(() =>
            expect(text()).toContain(
                'Dana Reyes may no longer take Access admin for Staff.',
            ),
        );

        expect(sentTo('DELETE')).toEqual(['/api/admin/roles/7']);
        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/admin/roles',
            '/api/admin/context',
            '/api/admin/roles',
            '/api/admin/roles',
        ]);
    });
});

const reviewed = (
    review: Partial<ReviewPage['review']>,
    items: ReviewItem[],
    groups: ReviewPage['groups'] = [],
): ReviewPage => ({
    review: {
        id: 3,
        kind: 'group',
        scopeId: 1,
        name: 'Staff',
        startedAt: '2026-12-19T10:00:00+00:00',
        startedBy: 'Sam Okafor',
        deadline: '2027-01-02T10:00:00+00:00',
        ended: false,
        ...review,
    },
    items,
    groups,
    canStart: true,
});

const person = (
    id: number,
    name: string,
    given: Partial<ReviewItem> = {},
): ReviewItem => ({
    id,
    personId: String(id),
    person: name,
    email: null,
    lastSignInAt: null,
    lastSignInApp: null,
    decision: null,
    decidedBy: null,
    decidedAt: null,
    canDecide: true,
    ...given,
});

describe('access reviews', () => {
    const rows = () => [
        ...document.querySelectorAll(
            '[aria-label="People to review"] tbody tr',
        ),
    ];
    const rowOf = (name: string) =>
        rows().find((row) => row.textContent?.includes(name))!;
    /** A row's button, whose name ends with its person's for a screen reader. */
    const press = (name: string, row: Element) =>
        [...row.querySelectorAll('button')]
            .find((element) => element.textContent?.trim().startsWith(name))
            ?.click();
    const dialog = async () => {
        await vi.waitFor(() =>
            expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
        );

        return document.querySelector('[role="dialog"]')!;
    };

    test('each person shows their last sign in; keeping sends at once, removing asks for a reason first, and the page reads again', async () => {
        const open3 = reviewed({}, [
            person(11, 'Dana Reyes', {
                lastSignInAt: '2026-12-18T09:30:00+00:00',
                lastSignInApp: 'Payroll',
            }),
            person(12, 'Lee Chen'),
            person(1, 'Sam Okafor', { canDecide: false }),
        ]);
        answering({
            'GET /api/admin/reviews/3': [200, open3],
            'POST /api/admin/groups/1/reviews/3/items/12': [
                200,
                { message: 'Lee Chen is kept.' },
            ],
            'POST /api/admin/groups/1/reviews/3/items/11': [
                200,
                { message: 'Dana Reyes is removed from Staff.' },
            ],
        });
        await open('/admin/reviews/3');

        expect(heading()).toBe('Review of Staff');
        expect(rowOf('Dana Reyes').textContent).toContain('at Payroll');
        expect(rowOf('Lee Chen').textContent).toContain('Never');
        expect(rowOf('Sam Okafor').querySelectorAll('button')).toHaveLength(0);

        press('Keep', rowOf('Lee Chen'));
        await vi.waitFor(() => expect(text()).toContain('Lee Chen is kept.'));

        press('Remove…', rowOf('Dana Reyes'));
        const removing = await dialog();
        expect(removing.textContent).toContain('Remove Dana Reyes from Staff?');
        expect(sentTo('POST')).toEqual([
            '/api/admin/groups/1/reviews/3/items/12',
        ]);
        fill('reason-11', 'Moved to the Lisbon office');
        removing
            .querySelector('form')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await vi.waitFor(() =>
            expect(text()).toContain('Dana Reyes is removed from Staff.'),
        );

        expect(sent.filter(({ method }) => method === 'POST')).toEqual([
            {
                method: 'POST',
                url: '/api/admin/groups/1/reviews/3/items/12',
                body: { decision: 'keep' },
            },
            {
                method: 'POST',
                url: '/api/admin/groups/1/reviews/3/items/11',
                body: {
                    decision: 'remove',
                    reason: 'Moved to the Lisbon office',
                },
            },
        ]);
        expect(sentTo('GET')).toEqual([
            '/api/session',
            '/api/admin/reviews/3',
            '/api/admin/context',
            '/api/admin/reviews/3',
            '/api/admin/reviews/3',
        ]);
    });

    test('an ended app review shows the unanswered as kept and its groups’ reviews, and “Review again” opens a new one', async () => {
        answering({
            'GET /api/admin/reviews/3': [
                200,
                reviewed(
                    {
                        kind: 'app',
                        scopeId: 'payroll',
                        name: 'Payroll',
                        ended: true,
                    },
                    [
                        person(11, 'Dana Reyes', {
                            decision: 'remove',
                            decidedBy: 'Sam Okafor',
                            decidedAt: '2026-12-20T10:00:00+00:00',
                            canDecide: false,
                        }),
                        person(12, 'Lee Chen', {
                            decision: 'keep',
                            canDecide: false,
                        }),
                    ],
                    [
                        { id: 1, name: 'Staff', reviewId: 2 },
                        { id: 2, name: 'Engineering', reviewId: null },
                    ],
                ),
            ],
            'POST /api/admin/apps/payroll/reviews': [
                201,
                { id: 4, message: 'A review of Payroll is started.' },
            ],
            'GET /api/admin/reviews/4': [
                200,
                reviewed(
                    { id: 4, kind: 'app', scopeId: 'payroll', name: 'Payroll' },
                    [],
                ),
            ],
        });
        await open('/admin/reviews/3');

        expect(text()).toContain('Ended');
        expect(rowOf('Dana Reyes').textContent).toContain(
            'Removed by Sam Okafor',
        );
        expect(rowOf('Lee Chen').textContent).toContain(
            'Kept: no answer by the deadline',
        );
        expect(document.querySelectorAll('tbody button')).toHaveLength(0);
        const link = (name: string) =>
            [...document.querySelectorAll('a')].find((element) =>
                element.textContent?.includes(name),
            );
        expect(link('Staff')?.getAttribute('href')).toBe('/admin/reviews/2');
        expect(link('Engineering')?.getAttribute('href')).toBe(
            '/admin/groups/2',
        );

        button('Review again…')?.click();
        const starting = await dialog();
        expect(starting.textContent).toContain('Review Payroll?');
        button('Start review', starting)?.click();

        await vi.waitFor(() =>
            expect(sentTo('GET')).toContain('/api/admin/reviews/4'),
        );
        expect(sentTo('POST')).toEqual(['/api/admin/apps/payroll/reviews']);
        expect(text()).toContain('A review of Payroll is started.');
    });

    test('an app’s Access tab starts a review of the people given it, which opens once made', async () => {
        answering({
            'GET /api/admin/apps/payroll?tab=access': [
                200,
                { ...payroll, tab: 'access', canReview: true },
            ],
            'POST /api/admin/apps/payroll/reviews': [
                201,
                { id: 4, message: 'A review of Payroll is started.' },
            ],
            'GET /api/admin/reviews/4': [
                200,
                reviewed(
                    { id: 4, kind: 'app', scopeId: 'payroll', name: 'Payroll' },
                    [],
                ),
            ],
        });
        await open('/admin/apps/payroll?tab=access');

        button('Start a review…')?.click();
        const starting = await dialog();
        expect(starting.textContent).toContain('Review Payroll?');
        expect(sentTo('POST')).toEqual([]);
        button('Start review', starting)?.click();

        await vi.waitFor(() => expect(heading()).toBe('Review of Payroll'));
        expect(sentTo('POST')).toEqual(['/api/admin/apps/payroll/reviews']);
        expect(navigateTo).toHaveBeenCalledWith('/admin/reviews/4');
        expect(useRouter().currentRoute.value.fullPath).toBe(
            '/admin/reviews/4',
        );
    });

    test.each([
        ['overview', true],
        ['access', false],
    ] as const)(
        'an app’s %s tab with canReview %s offers no review',
        async (tab, canReview) => {
            const route =
                tab === 'access'
                    ? '/admin/apps/payroll?tab=access'
                    : '/admin/apps/payroll';
            answering({
                [`GET /api${route}`]: [200, { ...payroll, tab, canReview }],
            });

            await open(route);

            expect(heading()).toBe('Payroll');
            expect(button('Start a review…')).toBeUndefined();
        },
    );

    test('the list says how many of a review’s people still wait, and of an ended one that the rest are kept', async () => {
        const listed = (
            id: number,
            name: string,
            ended: boolean,
        ): ReviewsPage['reviews'][number] => ({
            ...reviewed({ id, name, ended }, []).review,
            people: 3,
            waiting: 2,
        });
        answering({
            'GET /api/admin/reviews': [
                200,
                {
                    reviews: [
                        listed(4, 'Staff', false),
                        listed(3, 'Engineering', true),
                    ],
                } satisfies ReviewsPage,
            ],
        });
        await open('/admin/reviews');
        const cells = (name: string) =>
            [
                ...[
                    ...document.querySelectorAll(
                        '[aria-label="Reviews"] tbody tr',
                    ),
                ]
                    .find((row) => row.textContent?.includes(name))!
                    .querySelectorAll('td'),
            ].map((cell) => cell.textContent?.trim());

        expect(heading()).toBe('Reviews');
        expect(cells('Staff')[3]).toBe('2 of 3');
        expect(cells('Staff')[2]).not.toContain('Ended');
        expect(cells('Engineering')[3]).toBe('None: the rest are kept');
        expect(cells('Engineering')[2]).toContain('Ended');
        expect(
            [...document.querySelectorAll('[aria-label="Reviews"] a')].map(
                (link) => link.getAttribute('href'),
            ),
        ).toEqual(['/admin/reviews/4', '/admin/reviews/3']);
    });
});

describe('reports', () => {
    const report = (given: Partial<ReportsPage>): ReportsPage => ({
        tab: 'mfa',
        mfa: null,
        inactive: null,
        apps: null,
        ...given,
    });
    /** Each bar's words and how far its blue share reaches, in order. */
    const bars = () =>
        [...document.querySelectorAll('[data-report-bar]')].map((bar) => [
            bar.textContent?.replace(/\s+/g, ' ').trim(),
            bar.querySelector('rect.fill-signal')?.getAttribute('width'),
        ]);
    const tabs = () =>
        [
            ...document.querySelectorAll(
                'nav[aria-label="Reports sections"] a',
            ),
        ].map((tab) => [
            tab.textContent?.trim(),
            tab.getAttribute('href'),
            tab.getAttribute('aria-current'),
        ]);
    const cells = (table: string) =>
        [...document.querySelectorAll(`[aria-label="${table}"] tbody tr`)].map(
            (row) =>
                [...row.querySelectorAll('td')].map((cell) =>
                    cell.textContent?.replace(/\s+/g, ' ').trim(),
                ),
        );

    test('MFA adoption comes first: the share with a second factor or passkey, then each kind, each in words beside its bar', async () => {
        answering({
            'GET /api/admin/reports': [
                200,
                report({
                    mfa: {
                        people: 7,
                        withSecondFactor: 4,
                        kinds: [
                            { factor: 'totp', people: 3 },
                            { factor: 'passkey', people: 1 },
                            { factor: 'security-key', people: 0 },
                        ],
                    },
                }),
            ],
            'GET /api/admin/reports?tab=apps': [
                200,
                report({ tab: 'apps', apps: { days: 30, apps: [] } }),
            ],
        });
        await open('/admin/reports');

        expect(heading()).toBe('Reports');
        expect(tabs()).toEqual([
            ['MFA adoption', '/admin/reports', 'page'],
            ['Inactive accounts', '/admin/reports?tab=inactive', null],
            ['App usage', '/admin/reports?tab=apps', null],
        ]);
        expect(bars()).toEqual([
            ['With a second factor or passkey 4 of 7 people (57%)', '57%'],
            ['Authenticator app 3 of 7 people (43%)', '43%'],
            ['Passkey 1 of 7 people (14%)', '14%'],
            ['Security key 0 of 7 people (0%)', '0%'],
        ]);
        expect(text()).toContain('Offboarded people are left out.');

        (
            [
                ...document.querySelectorAll(
                    'nav[aria-label="Reports sections"] a',
                ),
            ].at(-1) as HTMLElement
        ).click();
        await vi.waitFor(() =>
            expect(text()).toContain('No apps are registered yet.'),
        );
        expect(sentTo('GET')).toContain('/api/admin/reports?tab=apps');
        expect(tabs().map(([, , current]) => current)).toEqual([
            null,
            null,
            'page',
        ]);
    });

    test('Inactive accounts: the share seen in 90 days, where seeing comes from and how long each source keeps it, and who wasn’t, never seen first', async () => {
        answering({
            'GET /api/admin/reports?tab=inactive': [
                200,
                report({
                    tab: 'inactive',
                    inactive: {
                        days: 90,
                        people: 7,
                        active: 5,
                        accounts: [
                            {
                                id: '7',
                                name: 'Bo Lindqvist',
                                email: 'bo@example.test',
                                joinedAt: '2026-06-01T09:00:00+00:00',
                                lastSeenAt: null,
                            },
                            {
                                id: '5',
                                name: 'Ali Haidari',
                                email: 'ali@example.test',
                                joinedAt: null,
                                lastSeenAt: '2026-09-24T09:59:00+00:00',
                            },
                        ],
                        logDays: 30,
                    },
                }),
            ],
        });
        await open('/admin/reports?tab=inactive');

        expect(bars()).toEqual([
            ['Seen in the last 90 days 5 of 7 people (71%)', '71%'],
        ]);
        expect(text()).toContain('which the security log keeps for 30 days');
        expect(text()).toContain('which is kept only until the session ends');
        const rows = cells('Inactive accounts');
        expect(
            [
                ...document.querySelectorAll(
                    '[aria-label="Inactive accounts"] a',
                ),
            ].map((link) => [
                link.textContent?.trim(),
                link.getAttribute('href'),
            ]),
        ).toEqual([
            ['Bo Lindqvist', '/admin/people/7'],
            ['Ali Haidari', '/admin/people/5'],
        ]);
        expect(rows[0]![0]).toContain('bo@example.test');
        expect(rows[0]![1]).toBe(fullDate('2026-06-01T09:00:00+00:00'));
        expect(rows[0]![2]).toBe('Never');
        expect(rows[1]![1]).toBe('');
        expect(rows[1]![2]).toBe(fullDate('2026-09-24T09:59:00+00:00'));
        expect(text()).not.toContain('are listed');
    });

    test('Inactive accounts says when it lists only those unseen longest, and when everyone was seen', async () => {
        const account = {
            id: '5',
            name: 'Ali Haidari',
            email: 'ali@example.test',
            joinedAt: '2026-06-01T09:00:00+00:00',
            lastSeenAt: null,
        };
        answering({
            'GET /api/admin/reports?tab=inactive': [
                [
                    200,
                    report({
                        tab: 'inactive',
                        inactive: {
                            days: 90,
                            people: 250,
                            active: 100,
                            accounts: [account],
                            logDays: 180,
                        },
                    }),
                ],
                [
                    200,
                    report({
                        tab: 'inactive',
                        inactive: {
                            days: 90,
                            people: 3,
                            active: 3,
                            accounts: [],
                            logDays: 180,
                        },
                    }),
                ],
            ],
        });
        await open('/admin/reports?tab=inactive');

        expect(text()).toContain(
            'The 1 unseen longest of 150 inactive accounts are listed.',
        );

        mounted.forEach((app) => app.unmount());
        mounted = [];
        await open('/admin/reports?tab=inactive');

        expect(text()).toContain(
            'Everyone who can sign in was seen in the last 90 days.',
        );
        expect(
            document.querySelector('[aria-label="Inactive accounts"]'),
        ).toBeNull();
    });

    test('App usage: each app’s people active in 30 days beside its bar, its first and latest sign in, and an app nobody signed in to', async () => {
        answering({
            'GET /api/admin/reports?tab=apps': [
                200,
                report({
                    tab: 'apps',
                    apps: {
                        days: 30,
                        apps: [
                            {
                                id: 'portal',
                                name: 'Old portal',
                                retired: true,
                                people: 1,
                                active: 0,
                                firstSignInAt: '2026-06-06T10:00:00+00:00',
                                lastSignInAt: '2026-06-06T10:00:00+00:00',
                            },
                            {
                                id: 'payroll',
                                name: 'Payroll',
                                retired: false,
                                people: 2,
                                active: 1,
                                firstSignInAt: '2026-08-25T10:00:00+00:00',
                                lastSignInAt: '2026-12-13T10:00:00+00:00',
                            },
                            {
                                id: 'wiki',
                                name: 'Wiki',
                                retired: false,
                                people: 0,
                                active: 0,
                                firstSignInAt: null,
                                lastSignInAt: null,
                            },
                        ],
                    },
                }),
            ],
        });
        await open('/admin/reports?tab=apps');

        expect(cells('App usage')).toEqual([
            [
                'Old portal Retired',
                '0 of 1 person (0%)',
                fullDate('2026-06-06T10:00:00+00:00'),
                fullDate('2026-06-06T10:00:00+00:00'),
            ],
            [
                'Payroll',
                '1 of 2 people (50%)',
                fullDate('2026-08-25T10:00:00+00:00'),
                fullDate('2026-12-13T10:00:00+00:00'),
            ],
            ['Wiki', 'Nobody has signed in yet', 'Never', 'Never'],
        ]);
        expect(bars().map(([, width]) => width)).toEqual(['0%', '50%']);
        expect(text()).toContain('with an ID token');
        expect(
            [...document.querySelectorAll('[aria-label="App usage"] a')].map(
                (link) => link.getAttribute('href'),
            ),
        ).toEqual([
            '/admin/apps/portal',
            '/admin/apps/payroll',
            '/admin/apps/wiki',
        ]);
    });

    test('reads its times on a 24-hour clock, as the rest of the console does', async () => {
        // 22:58 in the viewer's zone, whichever it is.
        const evening = new Date(2026, 11, 13, 22, 58).toISOString();
        answering({
            'GET /api/admin/reports?tab=apps': [
                200,
                report({
                    tab: 'apps',
                    apps: {
                        days: 30,
                        apps: [
                            {
                                id: 'payroll',
                                name: 'Payroll',
                                retired: false,
                                people: 1,
                                active: 1,
                                firstSignInAt: evening,
                                lastSignInAt: evening,
                            },
                        ],
                    },
                }),
            ],
            'GET /api/admin/reports?tab=inactive': [
                200,
                report({
                    tab: 'inactive',
                    inactive: {
                        days: 90,
                        people: 1,
                        active: 0,
                        accounts: [
                            {
                                id: '4',
                                name: 'Dana Reyes',
                                email: 'dana@example.com',
                                joinedAt: evening,
                                lastSeenAt: evening,
                            },
                        ],
                        logDays: 30,
                    },
                }),
            ],
        });

        for (const [tab, table, times] of [
            ['apps', 'App usage', [2, 3]],
            ['inactive', 'Inactive accounts', [1, 2]],
        ] as const) {
            await open(`/admin/reports?tab=${tab}`);
            const row = cells(table)[0]!;

            for (const column of times) {
                expect(row[column]).toContain('22:58');
                expect(row[column]).not.toMatch(/AM|PM/i);
            }
        }
    });
});
