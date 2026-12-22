<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Keyring\Http\Middleware\RequireEnrollment as KeyringRequireEnrollment;
use Lanyard\Http\Interactions;

/**
 * Keyring's keyring.enrolled, which also lets through the answer to
 * Lanyard's logout question, so a client can still sign out someone who
 * has yet to add a second factor. Lanyard gives every answer one route
 * name, lanyard.interactions.decide, so naming it in
 * keyring.enrollment_except would let consent and no-access answers
 * through too: an access request filed from a page opened before the hold.
 */
class RequireEnrollment extends KeyringRequireEnrollment
{
    protected function isExcepted(Request $request, ?string $url): bool
    {
        return parent::isExcepted($request, $url)
            || ($request->routeIs('lanyard.interactions.decide') && $request->route('kind') === Interactions::LOGOUT);
    }
}
