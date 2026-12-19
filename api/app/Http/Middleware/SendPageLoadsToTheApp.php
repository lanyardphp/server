<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keyring's routes sit under keyring.prefix ("api"), and the Nuxt app's
 * page for each is the same path without it. A page load of one, such as
 * an emailed link or one of Keyring's own redirects, goes to that page with
 * its query untouched (a signed link's signature covers it) before the
 * controller runs, so nothing is done for the load that the page's own
 * JSON request then does again, like presenting a challenge, and anything
 * flashed for the page is kept for that request. While the
 * console is still React, an Inertia visit gets a full load (409) instead,
 * since Inertia can't show the Nuxt app's page.
 */
class SendPageLoadsToTheApp
{
    public function handle(Request $request, Closure $next): Response
    {
        $prefix = trim((string) config('keyring.prefix'), '/');

        if ($prefix === '' || ! $request->is($prefix.'/*')) {
            return $next($request);
        }

        if (! in_array($request->method(), ['GET', 'HEAD'], true) || $request->expectsJson()) {
            return $next($request);
        }

        // The rest of the path as sent; a slash or backslash at its start
        // would make the page another site's.
        $page = ltrim(substr($request->getPathInfo(), strlen($prefix) + 1), '/\\');
        $query = $request->server->get('QUERY_STRING');

        // Whatever was flashed for the page, such as Keyring's "signed-out",
        // is for the app's first request there, not for this redirect.
        $request->session()->reflash();

        return Inertia::location(url($page).($query ? '?'.$query : ''));
    }
}
