<?php

use App\Http\Controllers\Settings\ProfileController;
use App\Http\Controllers\Settings\SecurityController;
use Illuminate\Support\Facades\Route;

// Settings, under /api with the rest of the Nuxt app's endpoints (routes/api.php).

Route::middleware(['auth'])->group(function () {
    Route::get('settings/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('settings/profile', [ProfileController::class, 'update'])->name('profile.update');
});

Route::middleware(['auth', 'verified'])->group(function () {
    // Changing how someone signs in, or deleting the account, needs a recent
    // verification. Keyring asks for a second factor when the user has one.
    Route::middleware('keyring.fresh:15m')->group(function () {
        Route::get('settings/security', [SecurityController::class, 'edit'])->name('security.edit');
        Route::delete('settings/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

        // Where a second factor is optional, the security page's "Skip for
        // now": it changes how they sign in from then on, as adding one does.
        Route::post('settings/security/skip-second-factor', [SecurityController::class, 'skipSecondFactor'])
            ->middleware('keyring.not-impersonating')
            ->name('security.skip-second-factor');
    });

    // The theme lives in a cookie the page sets itself: the endpoint only
    // tells the page whether it may show.
    Route::get('settings/appearance', fn () => response()->noContent())->name('appearance.edit');
});
