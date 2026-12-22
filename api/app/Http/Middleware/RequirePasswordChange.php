<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Keyring\Http\Middleware\RequirePasswordChange as KeyringRequirePasswordChange;
use Lanyard\Http\Interactions;

/**
 * Keyring's hold for a new password, which also lets through the answer to
 * Lanyard's logout question, as RequireEnrollment does and for the same
 * reason: keyring.password_change_except can only name every answer.
 */
class RequirePasswordChange extends KeyringRequirePasswordChange
{
    protected function isExcepted(Request $request): bool
    {
        return parent::isExcepted($request)
            || ($request->routeIs('lanyard.interactions.decide') && $request->route('kind') === Interactions::LOGOUT);
    }
}
