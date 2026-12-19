<?php

namespace App\Http\Controllers\Admin;

use App\Admin\ConsoleContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The console's frame (the nav, the admin's roles, any break-glass owner),
 * which the Nuxt app's admin layout asks for beside each page's own data,
 * and the two pages that show the admin's roles: Overview, and the page
 * someone eligible with no role active is sent to.
 *
 * @internal
 */
final class ConsoleController extends Controller
{
    public function __construct(private readonly ConsoleContext $context) {}

    public function context(Request $request): JsonResponse
    {
        return response()->json($this->context->of(self::adminId($request)));
    }

    public function home(Request $request): JsonResponse
    {
        return response()->json(['adminRoles' => $this->context->roles(self::adminId($request))]);
    }

    public function activate(Request $request): JsonResponse
    {
        return response()->json(['adminRoles' => $this->context->roles(self::adminId($request))]);
    }

    private static function adminId(Request $request): string
    {
        return (string) $request->user()->getAuthIdentifier();
    }
}
