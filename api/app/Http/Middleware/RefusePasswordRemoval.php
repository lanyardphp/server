<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keyring's DELETE /user/password lets someone whose passkey signs in
 * without it remove their password. Nothing here offers that, and from a
 * stolen session it would leave the account passwordless, so the route
 * answers 404 until passwordless accounts are wanted. It goes by the
 * route's name, which holds under any prefix and with cached routes.
 */
class RefusePasswordRemoval
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_if($request->routeIs('user-password.destroy'), 404);

        return $next($request);
    }
}
