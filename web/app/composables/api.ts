import {
    fieldErrors,
    request,
    routes,
    type Answer,
    type Destination,
} from '@entity/keyring/vue-headless';
import { moveTo } from '~/utils/move';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** How long a prefetched page's data waits to be used, as Inertia's prefetch. */
const PREFETCH_FOR = 30_000;

/** How long the pointer rests on a link before its page's data is prefetched. */
const HOVER_FOR = 75;

/** Laravel's answer on a route behind `verified` to someone who hasn't verified their address yet. */
const UNVERIFIED = 'Your email address is not verified.';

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
    if (method !== 'GET') {
        prefetched.clear();
    }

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

    if (answer.error?.status === 403 && answer.data?.reason === 'activate') {
        return redirectTo('/admin/activate', answer);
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
 * signed in; a verified address shows its message; a sign in that ran out
 * takes its errors to the page it goes to (takeFlashedErrors()).
 */
export async function go(to: Destination): Promise<void> {
    if (to.httpStatus === 401 && to.redirect === null) {
        await request('POST', '/api/session/intended', {
            path: useRouter().currentRoute.value.fullPath,
        });

        return follow(routes.login);
    }

    if (
        to.status === 'email-verified' &&
        typeof to.answer.message === 'string'
    ) {
        useToast().add({ title: to.answer.message });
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
 * passes `offOrigin`.
 */
export async function follow(
    to: string | Destination,
    { offOrigin = false } = {},
): Promise<void> {
    const router = useRouter();
    const move = moveTo(
        typeof to === 'string' ? to : (to.redirect ?? routes.login),
        {
            origin: location.origin,
            isAppPage: (path) => router.resolve(path).name !== 'not-found',
            onEmailedLinkPage:
                router.currentRoute.value.meta.emailedLink === true,
        },
        { offOrigin },
    );

    await ('load' in move
        ? navigateTo(move.load, { external: true })
        : navigateTo(move.push));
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

/**
 * Starts loading the data of the app's page at `path` from /api, for the
 * next call() to it within 30 seconds to take. Any change made meanwhile
 * (a call() that isn't a GET) drops what was prefetched.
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
 * The fetch() Keyring's json() sends with. A 419 (the session ran out
 * under the page, taking its CSRF token) is sent once more, after
 * /api/session has set a new XSRF-TOKEN cookie, with that token.
 */
export async function fetchRenewingCsrf(
    url: string,
    init: Omit<RequestInit, 'headers'> & { headers: Record<string, string> },
): Promise<Response> {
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
