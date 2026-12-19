import type { Ref } from 'vue';
import type { AdminContext, ShownSecret } from '~/types/api';

/**
 * A console page's own data (usePageData()), then the console's frame for
 * the admin layout: its nav, the admin's roles and any break-glass owner.
 * The frame is asked for only while the browser stays, so a page that was
 * sent on (to sign in, to activate a role, to the confirm page) asks for
 * nothing more. A link to another of the page's filters or tabs keeps the
 * page, and with it what's focused, and asks for its data again.
 */
export async function useConsolePage<P extends Record<string, any>>() {
    const router = useRouter();
    const { path } = router.currentRoute.value;
    let reload = async () => {};

    // Before the first await, so it stops with the page.
    watch(
        () => router.currentRoute.value.fullPath,
        () => {
            if (router.currentRoute.value.path === path) {
                void reload();
            }
        },
    );

    await useSession();
    const page = await usePageData<P>();
    reload = page.reload;

    if (page.data.value !== null || page.refused.value !== null) {
        const answer = await call<AdminContext>('GET', '/api/admin/context');
        useState<AdminContext | null>('admin-context').value = answer.ok
            ? answer.data
            : null;
    }

    return page;
}

/** An app's page in the console. */
export function appPath(id: string, tab?: string): string {
    const path = `/admin/apps/${encodeURIComponent(id)}`;

    return tab === undefined ? path : `${path}?tab=${tab}`;
}

function shownSecret() {
    return useState<ShownSecret | null>('shown-secret', () => null);
}

/**
 * Keeps an app's new secret for its page to show once (useShownSecret()):
 * in this tab's memory alone, never in the URL, history, storage or the
 * session.
 */
export function showSecretOnce(secret: ShownSecret): void {
    shownSecret().value = secret;
}

/** The secret waiting to be shown once on the app's page (shownOnce()). */
export function useShownSecret(): Ref<ShownSecret | null> {
    return shownOnce(shownSecret());
}

/**
 * Something the page shows once, such as a secret or an invitation link,
 * forgotten as the page moves on (another page, or this one with another
 * tab or query) and when the tab is hidden (pagehide): the app's HTML isn't
 * no-store, so the page may go into the back/forward cache and come back
 * with whatever it showed.
 */
export function shownOnce<T>(shown: Ref<T | null>): Ref<T | null> {
    const forget = () => {
        shown.value = null;
    };

    onBeforeRouteLeave(forget);
    onBeforeRouteUpdate(forget);
    onMounted(() => addEventListener('pagehide', forget));
    onBeforeUnmount(() => removeEventListener('pagehide', forget));

    return shown;
}
