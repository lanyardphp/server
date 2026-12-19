<?php

use App\Http\Controllers\DemoLocationController;
use App\Http\Controllers\SessionController;
use Illuminate\Support\Facades\Route;

/*
 * The Nuxt app's endpoints, under /api in the web group (bootstrap/app.php):
 * the same session and CSRF check as the pages, on this origin only.
 */

Route::get('session', [SessionController::class, 'show'])->name('session');
Route::post('session/intended', [SessionController::class, 'intended'])->name('session.intended');

// The login page's "Pretend to be in" picker, with KEYRING_LOCATOR=demo.
Route::post('demo-location', DemoLocationController::class)->name('demo-location');
