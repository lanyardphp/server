import { routes, useForm } from '@entity/keyring/vue-headless';
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { h } from 'vue';
import { PersonLayout } from '#components';
import {
    call,
    follow,
    go,
    prefetch,
    prefetchOnHover,
    takeFlashedErrors,
} from '~/composables/api';
import { mountInApp } from './in-app';

const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }));
mockNuxtImport('navigateTo', () => navigateTo);

type Sent = { method: string; url: string; body: unknown; xsrf?: string };

let sent: Sent[] = [];
let answers: Array<[number, unknown]> = [];

/** What the server answers to the next requests, in order: a status and a JSON body. */
function answering(...given: Array<[number, unknown]>) {
    answers = given;
}

/** The paths the browser was sent to, in order. */
const wentTo = () => navigateTo.mock.calls.map(([to]) => to as string);

beforeEach(() => {
    sent = [];
    answers = [];
    navigateTo.mockReset();
    document.cookie = 'XSRF-TOKEN=first';
    vi.stubGlobal(
        'fetch',
        vi.fn(
            async (
                url: string,
                init: RequestInit & { headers: Record<string, string> },
            ) => {
                sent.push({
                    method: init.method ?? 'GET',
                    url,
                    body: init.body
                        ? JSON.parse(init.body as string)
                        : undefined,
                    xsrf: init.headers?.['X-XSRF-TOKEN'],
                });

                if (url === '/api/session') {
                    document.cookie = 'XSRF-TOKEN=renewed';
                }

                const [status, body] = answers.shift() ?? [200, {}];

                return new Response(
                    status === 204 ? null : JSON.stringify(body),
                    {
                        status,
                        headers: { 'Content-Type': 'application/json' },
                    },
                );
            },
        ),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    useToast().clear();
});

describe('call() goes where an answer sends the browser', () => {
    test('a guest notes the page they were on, then signs in', async () => {
        await useRouter().push('/admin/apps?filter=confidential');
        answering([401, { message: 'Unauthenticated.' }], [204, null]);

        await call('GET', '/api/admin/apps');

        expect(sent.map(({ method, url }) => `${method} ${url}`)).toEqual([
            'GET /api/admin/apps',
            'POST /api/session/intended',
        ]);
        expect(sent[1]?.body).toEqual({
            path: '/admin/apps?filter=confidential',
        });
        expect(wentTo()).toEqual(['/login']);
    });

    test.each([
        ['signed-out', 'Your session ended. Sign in again.'],
        ['sign-in-to-verify', 'Sign in to verify your email address.'],
    ])(
        'a 401 naming a page (%s) goes there, noting nothing',
        async (status, message) => {
            answering([
                401,
                { status, message, page: 'login', redirect: '/api/login' },
            ]);

            const answer = await call('GET', '/api/session');

            expect(sent).toHaveLength(1);
            expect(wentTo()).toEqual(['/login']);
            expect(answer.message).toBe(message);
        },
    );

    test.each(['enroll-first', 'change-password'])(
        'someone held by %s goes to the security page',
        async (status) => {
            answering([
                403,
                { status, message: 'Not yet.', redirect: '/settings/security' },
            ]);

            await call('GET', '/api/dashboard');

            expect(wentTo()).toEqual(['/settings/security']);
        },
    );

    test('an admin with no role active goes to activate one', async () => {
        answering([
            403,
            {
                message: 'Activate a role first.',
                reason: 'activate',
                redirect: '/admin/activate',
            },
        ]);

        await call('GET', '/api/admin/apps');

        expect(wentTo()).toEqual(['/admin/activate']);
    });

    test('an unverified address goes to the page that asks to verify it', async () => {
        answering([403, { message: 'Your email address is not verified.' }]);

        await call('GET', '/api/dashboard');

        expect(wentTo()).toEqual(['/email/verify']);
    });

    test('a step-up goes to the confirm page', async () => {
        answering([
            423,
            {
                message: 'Confirm it’s you.',
                page: 'confirm',
                redirect: '/api/confirm',
            },
        ]);

        const answer = await call('DELETE', '/api/user/email');

        expect(answer.error?.status).toBe(423);
        expect(wentTo()).toEqual(['/confirm']);
    });

    test('a step-up that can’t happen here stays put with Keyring’s message, never round to /confirm', async () => {
        answering([
            403,
            {
                status: 'cannot-confirm',
                message: 'Nothing on this account can confirm it’s you yet.',
            },
        ]);

        const answer = await call('DELETE', '/api/user/sessions');

        expect(wentTo()).toEqual([]);
        expect(answer.data.status).toBe('cannot-confirm');
        expect(answer.message).toBe(
            'Nothing on this account can confirm it’s you yet.',
        );
    });

    test('a refused field stays on the page as its error', async () => {
        answering([
            422,
            {
                message: 'The name field is required.',
                errors: { name: ['The name field is required.'] },
            },
        ]);

        const answer = await call('POST', '/api/admin/apps', {});

        expect(wentTo()).toEqual([]);
        expect(answer.errors).toEqual({ name: 'The name field is required.' });
    });

    test('a first second factor asks for the current password on the page', async () => {
        answering([
            422,
            {
                message: 'Enter your password.',
                errors: { password: ['Enter your password.'] },
            },
        ]);

        const answer = await call('POST', routes.enroll('totp'), {});

        expect(wentTo()).toEqual([]);
        expect(answer.errors.password).toBe('Enter your password.');
    });

    test('a frozen account stays on the page, with what could make the change now', async () => {
        const frozen = {
            reason: 'recent-change',
            until: '2026-12-26T10:00:00+00:00',
            skip: ['passkey'],
        };
        answering([
            422,
            {
                message: 'Not this week.',
                errors: { authenticator: ['Not this week.'] },
                frozen,
            },
        ]);

        const answer = await call('DELETE', routes.authenticator('7'));

        expect(wentTo()).toEqual([]);
        expect(answer.reason).toBeNull();
        expect(answer.data.frozen).toEqual(frozen);
    });

    test('a sign in that ran out goes back to its page, its errors with it', async () => {
        answering([
            422,
            {
                message: 'Your sign in ran out.',
                errors: { email: ['Your sign in ran out. Start again.'] },
                page: 'login',
                redirect: '/api/login',
                reason: 'expired',
            },
        ]);

        await call('POST', routes.verify('login', 'totp'), { code: '123456' });

        expect(wentTo()).toEqual(['/login']);
        expect(takeFlashedErrors()).toEqual({
            email: 'Your sign in ran out. Start again.',
        });
        expect(takeFlashedErrors()).toEqual({});
    });

    test('a verified address shows its message, then goes where it says', async () => {
        answering([
            200,
            {
                status: 'email-verified',
                message: 'Your email address is verified.',
                justNow: true,
                redirect: '/dashboard',
            },
        ]);

        await call('GET', '/api/email/verify/1/hash?expires=1&signature=s');

        expect(useToast().toasts.value.map(({ title }) => title)).toEqual([
            'Your email address is verified.',
        ]);
        expect(wentTo()).toEqual(['/dashboard']);
    });

    test('a page’s own props stay where they are', async () => {
        answering([200, { page: 'login', props: { canResetPassword: true } }]);

        const answer = await call('GET', '/api/login');

        expect(wentTo()).toEqual([]);
        expect(answer.data.props).toEqual({ canResetPassword: true });
    });

    test('an added method’s continue is left to the page, which follows it once the codes are saved', async () => {
        answering([
            200,
            {
                status: 'authenticator-added',
                continue: '/oauth/authorize?client_id=a',
            },
        ]);

        const answer = await call('POST', routes.confirmEnrollment('totp'), {
            code: '123456',
        });

        expect(wentTo()).toEqual([]);

        await follow(answer.data.continue);

        expect(navigateTo.mock.calls).toEqual([
            ['/oauth/authorize?client_id=a', { external: true }],
        ]);
    });

    test('Keyring’s forms go the same way, through go()', async () => {
        answering([
            202,
            {
                status: 'challenge',
                page: 'challenge',
                redirect: '/api/login/challenge',
            },
        ]);
        const form = useForm(
            { email: '2fa@keyring.test', password: 'password' },
            { navigate: go },
        );

        await form.post(routes.login);

        expect(sent[0]).toMatchObject({ method: 'POST', url: '/api/login' });
        expect(wentTo()).toEqual(['/login/challenge']);
    });
});

describe('follow()', () => {
    const page = { render: () => null };

    test('pushes the app’s own page and loads anything else in full', async () => {
        useRouter().addRoute({
            name: 'probe',
            path: '/probe',
            component: page,
        });

        await follow('/api/probe?tab=1');
        await follow('/oauth/authorize?client_id=a');

        expect(navigateTo.mock.calls).toEqual([
            ['/probe?tab=1'],
            ['/oauth/authorize?client_id=a', { external: true }],
        ]);
    });

    test.each([
        '//evil.test',
        '/\\evil.test',
        '/\t/evil.test',
        'https://evil.test/',
        'javascript:alert(1)',
    ])('never takes “%s” anywhere but the start page', async (url) => {
        await follow(url);
        await follow(url, { offOrigin: false });

        expect(wentTo()).toEqual(['/', '/']);
    });

    test('takes an interaction decision’s redirect to the client, the logout one included', async () => {
        await follow('https://rp.test/signed-out?state=bye', {
            offOrigin: true,
        });

        expect(navigateTo.mock.calls).toEqual([
            ['https://rp.test/signed-out?state=bye', { external: true }],
        ]);
    });

    test('leaves a page an emailed link opened with a full load', async () => {
        const router = useRouter();
        router.addRoute({
            name: 'emailed',
            path: '/emailed/:token',
            component: page,
            meta: { emailedLink: true },
        });
        router.addRoute({ name: 'probe', path: '/probe', component: page });
        await router.push('/emailed/the-token');

        await follow('/api/probe');

        expect(navigateTo.mock.calls).toEqual([['/probe', { external: true }]]);
    });

    test('enters a page an emailed link opens with a full load, from any other page', async () => {
        const router = useRouter();
        router.addRoute({ name: 'probe', path: '/probe', component: page });
        await router.push('/probe');

        await follow('/email/verify/7/abc?expires=1&signature=s');
        await follow('/api/reset-password/the-token?email=a%40b.test');

        expect(navigateTo.mock.calls).toEqual([
            ['/email/verify/7/abc?expires=1&signature=s', { external: true }],
            ['/reset-password/the-token?email=a%40b.test', { external: true }],
        ]);
    });
});

describe('requests', () => {
    test('a 419 is sent once more, with the XSRF token /api/session renews', async () => {
        answering(
            [419, { message: 'CSRF token mismatch.' }],
            [200, { user: null }],
            [200, { name: 'Payroll' }],
        );

        const answer = await call('POST', '/api/admin/apps', {
            name: 'Payroll',
        });

        expect(
            sent.map(({ method, url, xsrf }) => [method, url, xsrf]),
        ).toEqual([
            ['POST', '/api/admin/apps', 'first'],
            ['GET', '/api/session', undefined],
            ['POST', '/api/admin/apps', 'renewed'],
        ]);
        expect(sent[2]?.body).toEqual({ name: 'Payroll' });
        expect(answer.data).toEqual({ name: 'Payroll' });
    });

    test('only once', async () => {
        answering([419, {}], [200, { user: null }], [419, {}]);

        const answer = await call('POST', '/api/admin/apps', {});

        expect(sent).toHaveLength(3);
        expect(answer.error?.status).toBe(419);
    });
});

describe('prefetching', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    });

    test('a link the pointer rests on for 75 ms has its page’s data loaded, which the page then takes once', async () => {
        const link = prefetchOnHover('/agents');
        answering([200, { agents: ['Wiki'] }], [200, { agents: [] }]);

        link.onPointerenter();
        vi.advanceTimersByTime(74);
        expect(sent).toHaveLength(0);
        vi.advanceTimersByTime(1);
        expect(sent.map(({ url }) => url)).toEqual(['/api/agents']);

        expect((await call('GET', '/api/agents')).data).toEqual({
            agents: ['Wiki'],
        });
        expect(sent).toHaveLength(1);

        expect((await call('GET', '/api/agents')).data).toEqual({ agents: [] });
        expect(sent).toHaveLength(2);
    });

    test('a pointer that passes over loads nothing', () => {
        const link = prefetchOnHover('/agents');

        link.onPointerenter();
        vi.advanceTimersByTime(50);
        link.onPointerleave();
        vi.advanceTimersByTime(1_000);

        expect(sent).toHaveLength(0);
    });

    test('what was prefetched is dropped after 30 seconds, or once anything changes', async () => {
        prefetch('/dashboard');
        vi.advanceTimersByTime(29_999);
        await call('GET', '/api/dashboard');
        expect(sent).toHaveLength(1);

        prefetch('/dashboard');
        vi.advanceTimersByTime(30_000);
        await call('GET', '/api/dashboard');

        prefetch('/agents');
        await call('POST', '/api/agents/wiki', {});
        await call('GET', '/api/agents');

        expect(sent.map(({ method, url }) => `${method} ${url}`)).toEqual([
            'GET /api/dashboard',
            'GET /api/dashboard',
            'GET /api/dashboard',
            'GET /api/agents',
            'POST /api/agents/wiki',
            'GET /api/agents',
        ]);
    });

    test('a change sent with one of Keyring’s forms drops it too', async () => {
        prefetch('/dashboard');
        const form = useForm({ password: 'a new password' }, { navigate: go });

        await form.put('/api/user/password');
        await call('GET', '/api/dashboard');

        expect(sent.map(({ method, url }) => `${method} ${url}`)).toEqual([
            'GET /api/dashboard',
            'PUT /api/user/password',
            'GET /api/dashboard',
        ]);
    });
});

describe('the person header', () => {
    const header = () =>
        mountInApp(() =>
            h(
                PersonLayout,
                {
                    tenant: 'Lanyard',
                    user: {
                        name: 'Two-Factor User',
                        email: '2fa@keyring.test',
                        adminConsole: false,
                    },
                },
                () => h('h1', 'Agents'),
            ),
        );

    test('prefetches Your apps and Agents on hover, never Security, which may ask for a fresh sign-in', async () => {
        const page = await header();
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
        const link = (name: string) =>
            page
                .findAll('nav[aria-label="Account"] a')
                .find((a) => a.text() === name)!;

        for (const name of ['Security', 'Agents', 'Your apps']) {
            await link(name).trigger('pointerenter');
            vi.advanceTimersByTime(75);
        }

        expect(sent.map(({ url }) => url)).toEqual([
            '/api/agents',
            '/api/dashboard',
        ]);

        page.unmount();
    });

    test('logs out through Keyring, then loads the start page in full', async () => {
        const page = await header();
        answering([204, null]);

        await page
            .get('header button[aria-haspopup="menu"]')
            .trigger('keydown', { key: 'Enter' });
        await flushPromises();
        const logOut = [
            ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
        ].find((item) => item.textContent?.trim() === 'Log out');
        logOut?.click();
        await flushPromises();

        expect(sent.map(({ method, url }) => `${method} ${url}`)).toEqual([
            'POST /api/logout',
        ]);
        expect(navigateTo.mock.calls).toEqual([['/', { external: true }]]);

        page.unmount();
    });
});
