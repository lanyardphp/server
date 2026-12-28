<?php

use App\Http\Controllers\Admin\AccessRequestsController;
use App\Http\Controllers\Admin\ActivityController;
use App\Http\Controllers\Admin\AdminRolesController;
use App\Http\Controllers\Admin\AppsController;
use App\Http\Controllers\Admin\AssignmentsController;
use App\Http\Controllers\Admin\ConsoleController;
use App\Http\Controllers\Admin\GroupsController;
use App\Http\Controllers\Admin\LockoutsController;
use App\Http\Controllers\Admin\MinimumLevelsController;
use App\Http\Controllers\Admin\PeopleController;
use App\Http\Controllers\Admin\ReportsController;
use App\Http\Controllers\Admin\ReviewsController;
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

// The data of the admin console's pages, which the Nuxt app shows, and what
// they change. Every one wants a second factor and a verification from the
// last 15 minutes; then the admin middleware wants an admin role active now
// (a 403 with the reason "activate" for someone eligible with none, just in
// time; with standing roles every grant is active).
Route::middleware(['auth', 'verified', 'keyring:aal2', 'keyring.fresh:15m'])
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::middleware('admin:eligible')->group(function () {
            // The console's frame around every page: its nav, the admin's roles, any break-glass owner.
            Route::get('context', [ConsoleController::class, 'context'])->name('context');
            // Taking a role wants a verification from the last 5 minutes, and so does its form, so
            // nothing typed in it is lost to one; ending one's own early doesn't. Just in time only:
            // with standing roles (lanyard.admin.standing_roles) each answers 404, the first two
            // after that verification.
            Route::get('activate', [ConsoleController::class, 'activate'])->middleware('keyring.fresh:5m')->name('activate');
            Route::post('activate', [ConsoleController::class, 'storeActivation'])->middleware('keyring.fresh:5m')->name('activate.store');
            Route::delete('activate/{role}', [ConsoleController::class, 'endActivation'])->name('activate.end');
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
            // An access review is started and decided under the group or app it's of.
            Route::post('apps/{client}/reviews', [ReviewsController::class, 'startForApp'])->where('client', '.+')->name('apps.reviews.store');
            Route::post('apps/{client}/reviews/{review}/items/{item}', [ReviewsController::class, 'decideForApp'])->where('client', '.+')->name('apps.reviews.decide');
            Route::get('requests', [AccessRequestsController::class, 'index'])->name('requests');
            Route::get('reviews', [ReviewsController::class, 'index'])->name('reviews');
            Route::get('reviews/{review}', [ReviewsController::class, 'show'])->name('reviews.show');
            Route::get('people', [PeopleController::class, 'index'])->name('people');
            Route::post('people/invite', [PeopleController::class, 'invite'])->name('people.invite');
            Route::get('people/{person}', [PeopleController::class, 'show'])->name('people.show');
            // A session by Keyring's handle for it, which leads nowhere but to the person's own.
            Route::delete('people/{person}/sessions/{session}', [PeopleController::class, 'endSession'])->name('sessions.destroy');
            Route::delete('people/{person}/sessions', [PeopleController::class, 'endSessions'])->name('sessions.destroy-all');
            Route::post('people/{person}/unlock', [LockoutsController::class, 'unlock'])->name('people.unlock');
            // Offboarding, letting someone sign in again and resetting their sign-in methods want a
            // verification from the last 5 minutes.
            Route::post('people/{person}/offboard', [PeopleController::class, 'offboard'])->middleware('keyring.fresh:5m')->name('people.offboard');
            Route::post('people/{person}/enable', [PeopleController::class, 'enable'])->middleware('keyring.fresh:5m')->name('people.enable');
            Route::post('people/{person}/factors/reset', [PeopleController::class, 'resetFactors'])->middleware('keyring.fresh:5m')->name('people.factors.reset');
            Route::get('lockouts', [LockoutsController::class, 'index'])->name('lockouts');
            Route::get('minimum-levels', [MinimumLevelsController::class, 'index'])->name('minimums');
            Route::get('groups', [GroupsController::class, 'index'])->name('groups');
            Route::post('groups', [GroupsController::class, 'store'])->name('groups.store');
            Route::get('groups/{group}', [GroupsController::class, 'show'])->name('groups.show');
            Route::patch('groups/{group}', [GroupsController::class, 'rename'])->name('groups.rename');
            Route::delete('groups/{group}', [GroupsController::class, 'destroy'])->name('groups.destroy');
            Route::patch('groups/{group}/minimum', [GroupsController::class, 'setMinimum'])->name('groups.minimum');
            Route::post('groups/{group}/members', [GroupsController::class, 'addMember'])->name('members.store');
            Route::delete('groups/{group}/members/{person}', [GroupsController::class, 'removeMember'])->name('members.destroy');
            Route::patch('groups/{group}/members/{person}/until', [AccessRequestsController::class, 'extendMembership'])->name('members.extend');
            Route::post('groups/{group}/reviews', [ReviewsController::class, 'startForGroup'])->name('groups.reviews.store');
            Route::post('groups/{group}/reviews/{review}/items/{item}', [ReviewsController::class, 'decideForGroup'])->name('groups.reviews.decide');
            Route::get('agents', [AppsController::class, 'agents'])->name('agents');
            Route::get('keys', [SigningKeysController::class, 'index'])->name('keys');
            Route::post('keys/rotate', [SigningKeysController::class, 'rotate'])->name('keys.rotate');
            // Revoking wants a verification from the last 5 minutes.
            Route::post('keys/{kid}/revoke', [SigningKeysController::class, 'revoke'])->middleware('keyring.fresh:5m')->name('keys.revoke');
            Route::get('activity', [ActivityController::class, 'index'])->name('activity');
            Route::get('reports', [ReportsController::class, 'index'])->name('reports');
            // A plain form post, so the browser downloads the answer; it wants a verification from the last 5 minutes.
            Route::post('activity/export', [ActivityController::class, 'export'])->middleware('keyring.fresh:5m')->name('activity.export');
            // An owner's: who may take which admin role, and changing it. Each wants a verification
            // from the last 5 minutes, the list too, so nothing typed in its form is lost to one.
            Route::middleware('keyring.fresh:5m')->group(function () {
                Route::get('roles', [AdminRolesController::class, 'index'])->name('roles');
                Route::post('roles', [AdminRolesController::class, 'store'])->name('roles.store');
                Route::delete('roles/{role}', [AdminRolesController::class, 'destroy'])->name('roles.destroy');
                Route::post('roles/{role}/end', [AdminRolesController::class, 'end'])->name('roles.end');
            });
        });
    });
