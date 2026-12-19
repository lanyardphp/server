<?php

use App\Http\Controllers\Admin\AccessRequestsController;
use App\Http\Controllers\Admin\ActivityController;
use App\Http\Controllers\Admin\AppsController;
use App\Http\Controllers\Admin\AssignmentsController;
use App\Http\Controllers\Admin\ConsoleController;
use App\Http\Controllers\Admin\SigningKeysController;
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

// The admin console's pages the Nuxt app shows, and what they change; the
// rest are still Inertia's (routes/admin.php). Every one wants a second
// factor and a verification from the last 15 minutes; then the admin
// middleware wants an admin role active now (a 403 with the reason
// "activate" for someone eligible with none).
Route::middleware(['auth', 'verified', 'keyring:aal2', 'keyring.fresh:15m'])
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::middleware('admin:eligible')->group(function () {
            // The console's frame around every page: its nav, the admin's roles, any break-glass owner.
            Route::get('context', [ConsoleController::class, 'context'])->name('context');
            Route::get('activate', [ConsoleController::class, 'activate'])->name('activate');
        });

        Route::middleware('admin')->group(function () {
            Route::get('/', [ConsoleController::class, 'home'])->name('home');
            Route::get('apps', [AppsController::class, 'index'])->name('apps');
            Route::get('apps/new', [AppsController::class, 'create'])->name('apps.create');
            Route::post('apps', [AppsController::class, 'store'])->name('apps.store');
            // An app's ID is a UUID, or the URL of its metadata document.
            Route::get('apps/{client}', [AppsController::class, 'show'])->where('client', '.+')->name('apps.show');
            Route::patch('apps/{client}/access', [AppsController::class, 'updateAccess'])->where('client', '.+')->name('apps.access');
            Route::patch('apps/{client}/settings', [AppsController::class, 'updateSettings'])->where('client', '.+')->name('apps.settings');
            Route::post('apps/{client}/secret', [AppsController::class, 'rotateSecret'])->where('client', '.+')->name('apps.secret');
            Route::post('apps/{client}/retire', [AppsController::class, 'retire'])->where('client', '.+')->name('apps.retire');
            // Who the app admits: a person, or a group (acting on the app's access, not on the group).
            Route::post('apps/{client}/people', [AssignmentsController::class, 'storePerson'])->where('client', '.+')->name('assignments.store');
            Route::delete('apps/{client}/people/{person}', [AssignmentsController::class, 'destroyPerson'])->where('client', '.+')->name('assignments.destroy');
            Route::post('apps/{client}/groups', [AssignmentsController::class, 'storeGroup'])->where('client', '.+')->name('assignments.groups.store');
            Route::delete('apps/{client}/groups/{group}', [AssignmentsController::class, 'destroyGroup'])->where('client', '.+')->name('assignments.groups.destroy');
            // A request, and a person's own access, under the app it's for.
            Route::post('apps/{client}/requests/{accessRequest}/approve', [AccessRequestsController::class, 'approve'])->where('client', '.+')->name('requests.approve');
            Route::post('apps/{client}/requests/{accessRequest}/decline', [AccessRequestsController::class, 'decline'])->where('client', '.+')->name('requests.decline');
            Route::patch('apps/{client}/people/{person}/until', [AccessRequestsController::class, 'extendAssignment'])->where('client', '.+')->name('assignments.extend');
            Route::get('requests', [AccessRequestsController::class, 'index'])->name('requests');
            Route::patch('groups/{group}/members/{person}/until', [AccessRequestsController::class, 'extendMembership'])->name('members.extend');
            Route::get('agents', [AppsController::class, 'agents'])->name('agents');
            Route::get('keys', [SigningKeysController::class, 'index'])->name('keys');
            Route::post('keys/rotate', [SigningKeysController::class, 'rotate'])->name('keys.rotate');
            // Revoking wants a verification from the last 5 minutes.
            Route::post('keys/{kid}/revoke', [SigningKeysController::class, 'revoke'])->middleware('keyring.fresh:5m')->name('keys.revoke');
            Route::get('activity', [ActivityController::class, 'index'])->name('activity');
            // A plain form post, so the browser downloads the answer; it wants a verification from the last 5 minutes.
            Route::post('activity/export', [ActivityController::class, 'export'])->middleware('keyring.fresh:5m')->name('activity.export');
        });
    });
