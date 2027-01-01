<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Keyring\Http\Middleware\RequireEnrollment as KeyringRequireEnrollment;
use Lanyard\Http\Interactions;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keyring's keyring.enrolled, which also lets through the answer to
 * Lanyard's logout question, so a client can still sign out someone who
 * has yet to add a second factor. Lanyard gives every answer one route
 * name, lanyard.interactions.decide, so naming it in
 * keyring.enrollment_except would let consent and no-access answers
 * through too: an access request filed from a page opened before the hold.
 *
 * Where the server makes a second factor optional, it also lets through
 * whoever may go without one and chose to (User::goesWithoutSecondFactor()):
 * until they choose, the hold is where they're offered one.
 */
class RequireEnrollment extends KeyringRequireEnrollment
{
    public function handle(Request $request, Closure $next, string $level = 'aal2', string ...$also): Response
    {
        $user = $this->keyring->guard()->user();

        // Only the hold's own level: a route that names one of its own still asks it.
        if ($level === 'aal2' && $also === [] && $user instanceof User && $user->goesWithoutSecondFactor()) {
            return $next($request);
        }

        return parent::handle($request, $next, $level, ...$also);
    }

    protected function isExcepted(Request $request, ?string $url): bool
    {
        return parent::isExcepted($request, $url)
            || ($request->routeIs('lanyard.interactions.decide') && $request->route('kind') === Interactions::LOGOUT);
    }
}
