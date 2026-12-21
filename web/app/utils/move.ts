/** Where follow() takes the browser: one of this app's pages, or a full page load. */
export type Move = { push: string } | { load: string };

/** What follow() needs to know about where the browser is. */
export type Here = {
    origin: string;
    /** Whether this app has a page for the path, rather than leaving it to Laravel. */
    isAppPage: (path: string) => boolean;
    /** Whether the app's page for the path is one an emailed link opens, whose document sends no Referer. */
    isEmailedLinkPage: (path: string) => boolean;
    /** Whether the page open now is one an emailed link opens. */
    onEmailedLinkPage: boolean;
};

/**
 * Where a URL from an answer takes the browser, read the way the browser
 * will read it: "/\evil.test" and "/\t/evil.test" (a browser drops the tab)
 * are "//evil.test", another site. Anywhere other than this origin goes to
 * the start page, unless `offOrigin` says the URL came from an interaction
 * decision, whose redirect the server built from what the client
 * registered. On this origin a Laravel route's path (Keyring's, under /api)
 * is the app's page at the same path without /api. A path the app has no
 * page for, such as /oauth/authorize, loads in full from Laravel. So does
 * entering a page an emailed link opens, whose token only a document that
 * sends no Referer may carry, and leaving one, so the tab doesn't keep that
 * document's Referrer-Policy.
 */
export function moveTo(
    url: string,
    here: Here,
    { offOrigin = false } = {},
): Move {
    let target: URL;

    try {
        target = new URL(url, here.origin);
    } catch {
        return { push: '/' };
    }

    if (target.protocol !== 'https:' && target.protocol !== 'http:') {
        return { push: '/' };
    }

    if (target.origin !== here.origin) {
        return offOrigin ? { load: target.href } : { push: '/' };
    }

    // One slash at its start, so that "/api//evil.test" stays on this site.
    const path =
        '/' +
        target.pathname.replace(/^\/api(?=\/|$)/, '').replace(/^[/\\]+/, '');
    const page = path + target.search + target.hash;

    return here.onEmailedLinkPage ||
        here.isEmailedLinkPage(path) ||
        !here.isAppPage(path)
        ? { load: page }
        : { push: page };
}
