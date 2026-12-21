<?php

use App\Http\Middleware\AdminConsole;
use App\Http\Middleware\ContentSecurityPolicy;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Lanyard\Health\Readiness;
use Lanyard\Http\Middleware\DenyFraming;
use Lanyard\Http\Middleware\NoSniff;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        // Liveness and readiness for a load balancer: outside the web group
        // (no session) and not throttled. /up is JSON, not Laravel's health
        // page (health:), which loads a script and fonts from CDNs.
        then: function (): void {
            Route::get('up', fn () => response()->json(['status' => 'up']))->name('up');
            Route::get('ready', [Readiness::class, 'response'])->name('ready');
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->alias(['admin' => AdminConsole::class]);

        // Lanyard puts its refusal of cookieless cross-site requests in
        // front of this group itself (lanyard.cross_site_refusal).
        $middleware->web(append: [
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
            DenyFraming::class,
            NoSniff::class,
            ContentSecurityPolicy::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
