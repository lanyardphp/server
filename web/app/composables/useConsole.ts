import type { Ref } from 'vue';
import type { AdminContext, ConsoleReview, ShownSecret } from '~/types/api';

/**
 * A console page's own data (usePageData()), then the console's frame for
 * the admin layout: its nav, the admin's roles and any break-glass owner.
 * The frame is asked for only while the browser stays, so a page that was
 * sent on (to sign in, to activate a role, to the confirm page) asks for
 * nothing more. A link to another of the page's filters or tabs keeps the
 * page, and with it what's focused, and asks for its data again, showing
 * the bar along the top until the newest ask's answer comes.
 */
export async function useConsolePage<P extends Record<string, any>>() {
    const router = useRouter();
    const indicator = useLoadingIndicator();
    const { path } = router.currentRoute.value;
    let reload = async () => {};
    let moves = 0;

    // Before the first await, so it stops with the page.
    watch(
        () => router.currentRoute.value.fullPath,
        async () => {
            const move = ++moves;

            if (router.currentRoute.value.path !== path) {
                return;
            }

            const reloaded = reload();

            // Nuxt ends its bar for a page it keeps as soon as the address
            // changes, through hooks that settle before the next task, long
            // before the data comes: the bar is the page's to run from then.
            await new Promise((resolve) => setTimeout(resolve));
            indicator.start();

            try {
                await reloaded;
            } finally {
                if (move === moves) {
                    indicator.finish();
                }
            }
        },
    );

    await useSession();
    const page = await usePageData<P>();
    reload = page.reload;

    if (page.data.value !== null || page.refused.value !== null) {
        await loadConsoleContext();
    }

    return page;
}

/** Asks for the console's frame again, as after a change to the admin's own roles. */
export async function loadConsoleContext(): Promise<void> {
    const context = useState<AdminContext | null>('admin-context');
    const answer = await call<AdminContext>('GET', '/api/admin/context');
    context.value = answer.ok ? answer.data : null;
}

/** An app's page in the console. */
export function appPath(id: string, tab?: string): string {
    const path = `/admin/apps/${encodeURIComponent(id)}`;

    return tab === undefined ? path : `${path}?tab=${tab}`;
}

/** Where a group's or app's reviews are started, and under it decided. */
export function reviewsUrl({
    kind,
    scopeId,
}: Pick<ConsoleReview, 'kind' | 'scopeId'>): string {
    return kind === 'group'
        ? `/api/admin/groups/${scopeId}/reviews`
        : `/api${appPath(String(scopeId))}/reviews`;
}

/**
 * Not useState(): Nuxt writes its state to sessionStorage when it reloads
 * the app itself, as it does on the next move after a deploy.
 */
const secret = shallowRef<ShownSecret | null>(null);

/**
 * Keeps an app's new secret for its page to show once (useShownSecret()):
 * in this tab's memory alone, never in the URL, history, storage or the
 * session.
 */
export function showSecretOnce(shown: ShownSecret): void {
    secret.value = shown;
}

/** The secret waiting to be shown once on the app's page (shownOnce()). */
export function useShownSecret(): Ref<ShownSecret | null> {
    return shownOnce(secret);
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
