<?php

namespace App\Http\Middleware;

use App\Support\LaravelPaths;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Keyring\Facades\Keyring;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keyring flashes a status ("email-changed", "device-reported") for the
 * page a page visit goes to next, and nothing for JSON: the Nuxt app keeps
 * the message for its next page. A page the app loads in full can't be
 * handed it, so its status is flashed for that page's first request: a
 * page Laravel still renders, or any page once the app leaves one an
 * emailed link opened, which it leaves in full so the tab drops that
 * page's Referrer-Policy.
 */
class FlashStatusForFullPageLoads
{
    /** The pages emailed links open and the routes their buttons post to. */
    private const array EMAILED_LINKS = [
        'password.reset', 'password.update',
        'verification.verify', 'verification.verify.store',
        'keyring.email.confirm', 'keyring.email.confirm.store',
        'keyring.email.revert', 'keyring.email.revert.store',
        'keyring.devices.report', 'keyring.devices.report.store',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (! $response instanceof JsonResponse || ! $request->hasSession()) {
            return $response;
        }

        $answer = $response->getData(true);
        $status = $answer['status'] ?? null;
        $redirect = $answer['redirect'] ?? null;

        if (is_string($status) && is_string($redirect) && Keyring::statusMessage($status) !== null
            && ($request->routeIs(...self::EMAILED_LINKS) || $this->rendersPage($redirect))) {
            $request->session()->flash('status', $status);
        }

        return $response;
    }

    /** Whether Laravel serves the URL's page, not the Nuxt app at its path without Keyring's prefix. */
    private function rendersPage(string $url): bool
    {
        $path = (string) parse_url($url, PHP_URL_PATH);
        $prefix = '/'.trim((string) config('keyring.prefix'), '/').'/';

        return ! str_starts_with($path, $prefix)
            && LaravelPaths::read(base_path('../docker/caddy/laravel-paths'))->serves($path, developing: false);
    }
}
