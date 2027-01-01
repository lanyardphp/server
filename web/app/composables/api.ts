import {
    fieldErrors,
    request,
    routes,
    type Answer,
    type Destination,
} from '@entity/keyring/vue-headless';
import type { Ref } from 'vue';
import type { InteractionKind, Session, SignInAlert } from '~/types/api';
import { moveTo } from '~/utils/move';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** How long a prefetched page's data waits to be used. */
const PREFETCH_FOR = 30_000;

/** How long the pointer rests on a link before its page's data is prefetched. */
const HOVER_FOR = 75;

/** Laravel's answer on a route behind `verified` to someone who hasn't verified their address yet. */
const UNVERIFIED = 'Your email address is not verified.';

/** Where this tab was when it was sent to add a second factor (sessionStorage). */
const CARRY_ON = 'lanyard.carry-on';

const prefetched = new Map<string, { at: number; answer: Promise<Answer> }>();

/**
 * A request to Laravel through Keyring's json() (the XSRF token, same-origin
 * cookies, JSON both ways), resolving to Keyring's Answer whatever the
 * status, after taking the browser wherever the answer sends it: Keyring's
 * redirects (a step-up's 423 included), a guest to sign in, someone held
 * for a second factor or a new password to the security page, someone
 * without an active admin role to activate one. What stays on the page
 * (field errors, a frozen account, `cannot-confirm`) is in the Answer.
 */
export async function call<T extends Record<string, any> = Record<string, any>>(
    method: Method,
    url: string,
    body?: unknown,
): Promise<Answer<T>> {
    const answer = (await ((method === 'GET' && takePrefetched(url)) ||
        request(method, url, body))) as Answer<T>;
    const to = leavingFor(answer);

    if (to !== null) {
        await go(to);
    }

    return answer;
}

/**
 * Where a failed answer that Keyring didn't send anywhere still goes, or
 * where a successful one redirects. A page's own props ({page, props})
 * stay where they are.
 */
function leavingFor(answer: Answer): Destination | null {
    if (answer.ok) {
        return answer.to?.redirect ? answer.to : null;
    }

    if (answer.to !== null) {
        return answer.to;
    }

    if (answer.error?.status === 403 && answer.message === UNVERIFIED) {
        return redirectTo('/email/verify', answer);
    }

    return null;
}

function redirectTo(url: string, answer: Answer): Destination {
    return {
        page: null,
        redirect: url,
        status: null,
        httpStatus: answer.error?.status ?? null,
        answer: answer.data ?? {},
    };
}

/**
 * Goes where one of Keyring's answers sends the browser: the `navigate`
 * for useForm(), useChallenge() and usePasskeyLogin(), and the end of
 * call(). A guest's 401 notes the page they were on, to come back to once
 * signed in; a verified address shows its message; any other status takes
 * its message to the page it goes to (takeStatus()), since nothing is
 * flashed for JSON, and a sign in that ran out its errors
 * (takeFlashedErrors()). A sign in keeps its "was this you?" alerts for
 * the dashboard (takeSignInAlerts()), and someone sent to add a second
 * factor the page they were on (takeCarryOn()). Who is signed in may have
 * changed, so the next page asks /api/session again.
 */
export async function go(to: Destination): Promise<void> {
    forgetSession();

    if (to.status === 'authenticated') {
        signInAlerts().value = Array.isArray(to.answer.alerts)
            ? to.answer.alerts
            : [];
        await preloadLanding(to);
    }

    if (to.status === 'enroll-first') {
        rememberCarryOn(to);
    }

    if (to.httpStatus === 401 && to.redirect === null) {
        await request('POST', '/api/session/intended', {
            path: useRouter().currentRoute.value.fullPath,
        });

        return follow(routes.login);
    }

    const message =
        to.status !== null && typeof to.answer.message === 'string'
            ? to.answer.message
            : null;

    // A status is for the page it sends the browser to: one a page that was
    // left at once never showed goes with it.
    if (to.status === 'email-verified' && message !== null) {
        useToast().add({ title: message });
    } else {
        flashedStatus().value = message;
        flashedStatusSlug().value = to.status;
    }

    if (to.httpStatus === 422) {
        flashedErrors().value = fieldErrors(to.answer.errors);
    }

    return follow(to);
}

/**
 * Takes the browser to a URL or one of Keyring's Destinations (its
 * `redirect`, or the login page for a guest's 401, the one answer without
 * one), as moveTo() says: this app's page, a full load, or the start page
 * for anywhere off this origin. Only an interaction decision's redirect
 * passes `offOrigin`; `inFull` loads even one of this app's pages in full.
 */
export async function follow(
    to: string | Destination,
    { offOrigin = false, inFull = false } = {},
): Promise<void> {
    const router = useRouter();
    const move = moveTo(
        typeof to === 'string' ? to : (to.redirect ?? routes.login),
        {
            origin: location.origin,
            isAppPage,
            isEmailedLinkPage: (path) =>
                router.resolve(path).meta.emailedLink === true,
            onEmailedLinkPage:
                router.currentRoute.value.meta.emailedLink === true,
        },
        { offOrigin },
    );

    if ('push' in move && !inFull) {
        await navigateTo(move.push);

        return;
    }

    await navigateTo('load' in move ? move.load : move.push, {
        external: true,
    });
}

/** Whether this app shows the page at `path`, rather than Laravel. */
export function isAppPage(path: string): boolean {
    return useRouter().resolve(path).name !== 'not-found';
}

/**
 * Who is signed in may have changed, so the next page asks /api/session
 * again. A status it brought that no page has shown yet, such as why the
 * session ended, stays to be shown.
 */
function forgetSession(): void {
    const session = useState<Session | null>('session');

    if (session.value?.statusMessage) {
        flashedStatus().value = session.value.statusMessage;
        flashedStatusSlug().value = session.value.status;
    }

    session.value = null;
}

function signInAlerts() {
    return useState<SignInAlert[]>('sign-in-alerts', () => []);
}

/** The "was this you?" alerts the sign in that led here brought, once. */
export function takeSignInAlerts(): SignInAlert[] {
    const alerts = signInAlerts().value;
    signInAlerts().value = [];

    return alerts;
}

/**
 * Notes the page this tab was on when an answer sent it to add a second
 * factor, unless that's the page it's sent to. Keyring keeps such a page
 * only for a navigation to Laravel (an authorize request), which it hands
 * back as `continue`; the app's own pages ask in JSON, so the app keeps
 * theirs, for the tab and across a reload.
 */
function rememberCarryOn(to: Destination): void {
    const here = useRouter().currentRoute.value;

    if (
        to.redirect !== null &&
        new URL(to.redirect, location.origin).pathname !== here.path
    ) {
        sessionStorage.setItem(CARRY_ON, here.fullPath);
    }
}

/** The page to carry on to now that a second factor is added, once. */
export function takeCarryOn(): string | null {
    const path = sessionStorage.getItem(CARRY_ON);
    sessionStorage.removeItem(CARRY_ON);

    return path;
}

function flashedErrors() {
    return useState<Record<string, string>>('flashed-errors', () => ({}));
}

/** The field errors an answer sent along to this page, such as why a sign in ran out: once. */
export function takeFlashedErrors(): Record<string, string> {
    const errors = flashedErrors().value;
    flashedErrors().value = {};

    return errors;
}

function flashedStatus() {
    return useState<string | null>('flashed-status', () => null);
}

/** Which status the flashed message is, such as "enroll-first". */
function flashedStatusSlug() {
    return useState<string | null>('flashed-status-slug', () => null);
}

/**
 * The message of the status that sent the browser here, such as "check
 * your email", once: from the answer go() followed, or, when the page was
 * loaded in full, the one the server flashed for /api/session. A page
 * that says some statuses in words of its own names them in `except`.
 */
export async function takeStatus({ except = [] as string[] } = {}): Promise<
    string | null
> {
    const session = await useSession();
    const message = flashedStatus().value ?? session.statusMessage;
    const status = await pendingStatus();

    flashedStatus().value = null;
    flashedStatusSlug().value = null;
    session.statusMessage = null;

    return except.includes(status ?? '') ? null : message;
}

/** Which status takeStatus() would take now, such as "enroll-first", leaving it to be taken. */
export async function pendingStatus(): Promise<string | null> {
    const session = await useSession();

    return flashedStatus().value === null
        ? session.status
        : flashedStatusSlug().value;
}

/**
 * One of Keyring's pages: its props, or the message of an answer that
 * refused it (too many attempts, say), or neither once call() has taken
 * the browser where the answer sent it. On a page an emailed link opens, a
 * 404 or 403 says the link is gone: what it was for no longer exists (a 404,
 * whose message names the model Laravel looked for), or its signature
 * doesn't hold (a 403).
 */
export type KeyringPage<P> =
    | { props: P; refused: null; linkGone: false }
    | { props: null; refused: string | null; linkGone: boolean };

/** Where Laravel sends someone signed in who opens a page for guests. */
const SIGNED_IN_HOME = '/dashboard';

/**
 * The props of the Keyring page the browser is on, from the same path
 * under /api with the same query (a signed link's signature covers it).
 * Keyring's routes for signing in and registering are for guests: Laravel
 * answers someone signed in, JSON or not, with a redirect a fetch can't
 * show, so with `forGuests` they go where it would send them instead.
 */
export async function loadKeyringPage<P>({ forGuests = false } = {}): Promise<
    KeyringPage<P>
> {
    if (forGuests && (await useSession()).user !== null) {
        await follow(SIGNED_IN_HOME);

        return { props: null, refused: null, linkGone: false };
    }

    const answer = await call<{ props?: P }>('GET', pageDataUrl());

    if (answer.ok && answer.data.props !== undefined) {
        return { props: answer.data.props, refused: null, linkGone: false };
    }

    if (answer.to !== null) {
        return { props: null, refused: null, linkGone: false };
    }

    const status = answer.error?.status;

    if (
        useRouter().currentRoute.value.meta.emailedLink === true &&
        (status === 403 || status === 404)
    ) {
        return { props: null, refused: null, linkGone: true };
    }

    return { props: null, refused: answer.message, linkGone: false };
}

/**
 * The data of the app's own page the browser is on, from the same path
 * under /api, and a way to ask for it again after a change. It's null
 * once call() has taken the browser where a refusal sent it (a guest to
 * sign in, someone held to the security page), or while the page shows a
 * refusal or failure nothing sent the browser on from, whose status is
 * `refused` (a 403, 404 or 5xx). Asked again while the browser is still
 * on the page, it's for the page's query now, which a link to another of
 * its filters or tabs changes, and an answer to an earlier ask that comes
 * after it is dropped. Once the browser has left the page, asking again
 * does nothing: a refusal would send it on from where it is now, a guest's
 * noting the sign-in page as the one to come back to.
 */
export async function usePageData<
    P extends Record<string, any> = Record<string, never>,
>() {
    const router = useRouter();
    const { path } = router.currentRoute.value;
    const data = ref<P | null>(null) as Ref<P | null>;
    const refused = ref<number | null>(null);
    let asks = 0;

    async function reload(): Promise<void> {
        if (router.currentRoute.value.path !== path) {
            return;
        }

        const ask = ++asks;
        const answer = await call<P>('GET', pageDataUrl());

        if (ask !== asks) {
            return;
        }

        data.value = answer.ok ? answer.data : null;
        refused.value =
            answer.ok || leavingFor(answer) !== null
                ? null
                : (answer.error?.status ?? null);
    }

    await reload();

    return { data, reload, refused };
}

/** Where Lanyard reads and answers its pages the app shows (lanyard.interactions.*, under routes.prefix). */
const INTERACTIONS = '/oauth/interactions';

/**
 * The address of the Lanyard page of this kind that the browser was sent
 * here with a handle for (its `?handle=`), which reads what the page shows
 * and takes the person's answer.
 */
function interactionUrl(kind: InteractionKind): string {
    const handle = useRouter().currentRoute.value.query.handle;

    return `${INTERACTIONS}/${kind}/${encodeURIComponent(typeof handle === 'string' ? handle : '')}`;
}

/** What a Lanyard page says once its handle is unknown, or its answer no longer counts. */
export const INTERACTION_EXPIRED =
    'This page has expired. Go back to the app you came from and start again.';

/**
 * What the Lanyard page of this kind shows (the consent page, no access,
 * the logout question, an error), or null for a handle Lanyard doesn't
 * know: another session's, used, or past its ten minutes.
 */
export async function loadInteraction<P>(
    kind: InteractionKind,
): Promise<P | null> {
    const answer = await call<P & Record<string, any>>(
        'GET',
        interactionUrl(kind),
    );

    return answer.ok ? answer.data : null;
}

/**
 * Sends the person's answer to the Lanyard page of this kind and, once it
 * counts, goes where Lanyard says, built from what it stored: back to the
 * authorize request, to the client, or after signing out, where the logout
 * request said. That may be another site, and it's a full page load, since
 * what the server holds has changed. Not through call(), which would follow
 * that `redirect` as one of Keyring's and keep the browser on this site. A
 * refusal that sends the browser somewhere (its `to`), such as a hold's to
 * the security page, is followed as call() follows it; any other (422,
 * 429) or a used handle (404) comes back for the page to show.
 */
export async function decide(
    kind: InteractionKind,
    body: Record<string, string> = {},
): Promise<Answer> {
    const answer = await request('POST', interactionUrl(kind), body);

    if (answer.ok && typeof answer.data.redirect === 'string') {
        await follow(answer.data.redirect, { offOrigin: true, inFull: true });
    }

    if (!answer.ok && answer.to !== null) {
        await go(answer.to);
    }

    return answer;
}

/**
 * The page's path under /api, with the page's query: a signed link's
 * signature covers it. The router's own route, which moves as soon as a
 * navigation does: useRoute() waits for the page before to finish, and a
 * page that sends the browser on as it loads never does.
 */
function pageDataUrl(): string {
    const { path, query } = useRouter().currentRoute.value;
    const search = new URLSearchParams(
        query as Record<string, string>,
    ).toString();

    return `/api${path}${search === '' ? '' : `?${search}`}`;
}

/**
 * Signs out with Keyring, then loads the start page in full, so nothing
 * the signed-in pages held stays in memory.
 */
export async function signOut(): Promise<void> {
    await call('POST', '/api/logout');
    await navigateTo('/', { external: true });
}

/**
 * Starts loading the data of the app's page at `path` from /api, for the
 * next call() to it within 30 seconds to take. Any change made meanwhile
 * (any request that isn't a GET, Keyring's forms too) drops what was
 * prefetched.
 */
export function prefetch(path: string): void {
    const url = `/api${path}`;
    const cached = prefetched.get(url);

    if (cached !== undefined && Date.now() - cached.at < PREFETCH_FOR) {
        return;
    }

    const answer = request('GET', url);
    // Nothing may be waiting for it: a network failure is no error then.
    answer.catch(() => prefetched.delete(url));
    prefetched.set(url, { at: Date.now(), answer });
}

/**
 * A sign in lands on one of the app's pages, usually the dashboard: its
 * session and data are asked for before the address moves, so the page
 * shows at once and nothing the signed-in session sends is still on its
 * way once the address says the page is there.
 */
async function preloadLanding(to: Destination): Promise<void> {
    const landing = new URL(to.redirect ?? '/', location.origin);

    if (
        landing.origin !== location.origin ||
        landing.pathname.startsWith('/api/') ||
        useRouter().resolve(landing.pathname).name === 'not-found'
    ) {
        return;
    }

    await useSession();
    const path = `${landing.pathname}${landing.search}`;
    prefetch(path);
    await prefetched.get(`/api${path}`)?.answer.catch(() => undefined);
}

function takePrefetched(url: string): Promise<Answer> | undefined {
    const cached = prefetched.get(url);
    prefetched.delete(url);

    return cached !== undefined && Date.now() - cached.at < PREFETCH_FOR
        ? cached.answer
        : undefined;
}

/** A link's listeners that prefetch its page once the pointer has rested on it for 75 ms. */
export function prefetchOnHover(path: string) {
    let timer: ReturnType<typeof setTimeout> | undefined;

    return {
        onPointerenter: () => {
            timer = setTimeout(() => prefetch(path), HOVER_FOR);
        },
        onPointerleave: () => clearTimeout(timer),
    };
}

/**
 * The fetch() Keyring's json() sends with, so every request: call()'s and
 * those of Keyring's forms. A change drops what was prefetched. A 419 (the
 * session ran out under the page, taking its CSRF token) is sent once
 * more, after /api/session has set a new XSRF-TOKEN cookie, with that
 * token.
 */
export async function fetchRenewingCsrf(
    url: string,
    init: Omit<RequestInit, 'headers'> & { headers: Record<string, string> },
): Promise<Response> {
    if (init.method !== 'GET') {
        prefetched.clear();
    }

    const response = await fetch(url, init);

    if (response.status !== 419) {
        return response;
    }

    await fetch('/api/session', {
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
        },
    });

    return fetch(url, {
        ...init,
        headers: { ...init.headers, 'X-XSRF-TOKEN': xsrfToken() },
    });
}

function xsrfToken(): string {
    const cookie =
        /(?:^|;\s*)XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1] ?? '';

    return decodeURIComponent(cookie);
}
