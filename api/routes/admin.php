<?php

use App\Http\Controllers\Admin\AccessRequestsController;
use App\Http\Controllers\Admin\ActivityController;
use App\Http\Controllers\Admin\GroupsController;
use App\Http\Controllers\Admin\LockoutsController;
use App\Http\Controllers\Admin\MinimumLevelsController;
use App\Http\Controllers\Admin\PeopleController;
use Illuminate\Support\Facades\Route;

// The admin console's pages Inertia still renders; the rest are the Nuxt
// app's, with their data under /api/admin (routes/api.php). Every page wants
// a second factor and a verification from the last 15 minutes; then the
// admin middleware wants an admin role active now, or sends someone eligible
// to activate one.
Route::middleware(['auth', 'verified', 'keyring:aal2', 'keyring.fresh:15m', 'admin'])
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::get('people', [PeopleController::class, 'index'])->name('people');
        Route::post('people/invite', [PeopleController::class, 'invite'])->name('people.invite');
        Route::get('people/{person}', [PeopleController::class, 'show'])->name('people.show');
        // A session by Keyring's handle for it, which leads nowhere but to the person's own.
        Route::delete('people/{person}/sessions/{session}', [PeopleController::class, 'endSession'])->name('sessions.destroy');
        Route::delete('people/{person}/sessions', [PeopleController::class, 'endSessions'])->name('sessions.destroy-all');
        Route::post('people/{person}/unlock', [LockoutsController::class, 'unlock'])->name('people.unlock');
        // Offboarding and letting someone sign in again want a verification from the last 5 minutes.
        Route::post('people/{person}/offboard', [PeopleController::class, 'offboard'])->middleware('keyring.fresh:5m')->name('people.offboard');
        Route::post('people/{person}/enable', [PeopleController::class, 'enable'])->middleware('keyring.fresh:5m')->name('people.enable');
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
        Route::get('requests', [AccessRequestsController::class, 'index'])->name('requests');
        Route::patch('groups/{group}/members/{person}/until', [AccessRequestsController::class, 'extendMembership'])->name('members.extend');
        Route::get('activity', [ActivityController::class, 'index'])->name('activity');
        // A plain form post, so the browser downloads the answer; it wants a verification from the last 5 minutes.
        Route::post('activity/export', [ActivityController::class, 'export'])->middleware('keyring.fresh:5m')->name('activity.export');
    });
