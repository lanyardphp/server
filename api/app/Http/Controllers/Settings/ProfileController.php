<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileUpdateRequest;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Keyring\Changes\EmailChanges;

class ProfileController extends Controller
{
    /**
     * Show the user's profile settings page.
     */
    public function edit(Request $request, EmailChanges $changes): JsonResponse
    {
        $pending = $changes->pending($request->user());

        return response()->json([
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'pendingEmail' => $pending === null ? null : [
                'email' => $pending->value,
                'confirmed' => $pending->confirmed_at !== null,
                'needsCurrentConfirmation' => $pending->needsCurrentConfirmation(),
                'expiresAt' => $pending->expires_at->toIso8601String(),
            ],
        ]);
    }

    /**
     * Update the user's name. The email address is protected by Keyring and
     * changes through its confirmed flow (POST /user/email) instead.
     */
    public function update(ProfileUpdateRequest $request): JsonResponse
    {
        $request->user()->update($request->validated());

        return response()->json(['message' => __('Profile updated.')]);
    }

    /**
     * Delete the user's account. Keyring removes their sign-in methods,
     * devices and sessions along with it.
     */
    public function destroy(Request $request): Response
    {
        $user = $request->user();

        Auth::logout();

        $user->delete();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
