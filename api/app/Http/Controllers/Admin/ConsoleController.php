<?php

namespace App\Http\Controllers\Admin;

use App\Admin\ConsoleContext;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The console's frame (the nav, the admin's roles, any break-glass owner),
 * which the Nuxt app's admin layout asks for beside each page's own data,
 * and the two pages that show the frame's roles alone: Overview, and the
 * page someone eligible with no role active is sent to. Those two only
 * guard the page, so they answer nothing of their own.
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

    public function home(): JsonResponse
    {
        return response()->json([]);
    }

    public function activate(): JsonResponse
    {
        return response()->json([]);
    }

    private static function adminId(Request $request): string
    {
        return (string) $request->user()->getAuthIdentifier();
    }
}
