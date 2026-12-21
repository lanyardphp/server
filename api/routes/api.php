<?php

use App\Http\Controllers\AskForAccessController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DemoLocationController;
use App\Http\Controllers\RevokeAgentController;
use App\Http\Controllers\SessionController;
use App\Http\Controllers\WelcomeController;
use App\Http\Controllers\YourAgentsController;
use Illuminate\Support\Facades\Route;

/*
 * The Nuxt app's endpoints, under /api in the web group (bootstrap/app.php):
 * the same session and CSRF check as the pages, on this origin only. The
 * app's page at /X reads its data from /api/X.
 */

Route::get('session', [SessionController::class, 'show'])->name('session');
Route::post('session/intended', [SessionController::class, 'intended'])->name('session.intended');

// The login page's "Pretend to be in" picker, with KEYRING_LOCATOR=demo.
Route::post('demo-location', DemoLocationController::class)->name('demo-location');

Route::get('/', WelcomeController::class)->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', DashboardController::class)->name('dashboard');
    Route::post('access-requests', AskForAccessController::class)->name('access-requests');
    Route::get('agents', YourAgentsController::class)->name('agents');
    Route::post('agents/revoke', RevokeAgentController::class)->name('agents.revoke');
});

require __DIR__.'/settings.php';
