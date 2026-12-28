<?php

namespace App\Http\Controllers;

use App\Support\DemoLocator;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Keyring\Facades\Keyring;
use Lanyard\Admin\AdminRoles;

/**
 * The session as the Nuxt app sees it: who is signed in, and whether they
 * may take an admin role, which every page reads first, and where a guest
 * was going, kept for after they sign in.
 */
class SessionController extends Controller
{
    /**
     * A path on this site as a browser reads it: one slash at the start, and
     * no backslash or control character anywhere, since a browser reads a
     * backslash as a slash and drops a tab ("/\t/evil.test" is
     * "//evil.test").
     */
    private const string SAME_ORIGIN_PATH = '~^/(?![/\\\\])[^\\\\\p{Cc}]*$~u';

    public function show(Request $request, AdminRoles $roles): JsonResponse
    {
        $user = $request->user();
        $status = $request->session()->get('status');

        return response()->json([
            'user' => $user === null ? null : [
                'name' => $user->name,
                'email' => $user->email,
                'emailVerified' => $user->hasVerifiedEmail(),
                // The menu's link to the admin console: anyone who may take an admin role, active or
                // not; the console decides the rest.
                'adminConsole' => $roles->of((string) $user->getAuthIdentifier()) !== [],
            ],
            'name' => config('app.name'),
            // Laravel's clock, which the test clock moves.
            'now' => now(),
            'status' => $status,
            'statusMessage' => Keyring::statusMessage($status),
            'replaceRecoveryCodes' => (bool) $user?->keyring->shouldReplaceRecoveryCodes(),
            'demoLocation' => DemoLocator::picker($request),
            // Where the demo accounts exist, which the login page points to.
            'demo' => app()->environment(DatabaseSeeder::ENVIRONMENTS),
        ]);
    }

    public function intended(Request $request): Response
    {
        $path = $request->validate([
            'path' => ['required', 'string', 'max:2048', 'regex:'.self::SAME_ORIGIN_PATH],
        ])['path'];

        $request->session()->put('url.intended', url($path));

        return response()->noContent();
    }
}
