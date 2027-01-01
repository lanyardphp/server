<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Contracts\Support\Responsable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Keyring\Contracts\Enrollable;
use Keyring\Contracts\Responses\StatusResponse;
use Keyring\Devices\DeviceManager;
use Keyring\Facades\Keyring;
use Keyring\Login\Detours;
use Keyring\Models\Authenticator;
use Keyring\Models\SecurityEvent;
use Keyring\Sessions\SessionAssurance;
use Keyring\Sessions\Sessions;

class SecurityController extends Controller
{
    /**
     * Sign-in methods, devices, sessions and recent activity. Changes go
     * straight to Keyring's routes (/api/user/authenticators,
     * /api/user/devices, /api/user/sessions, /api/user/password).
     *
     * This is also where Keyring sends people who have something to do
     * first: set up a second factor (keyring.enrollment_url) or choose a new
     * password (keyring.password_change_url). The page says which. Until the
     * password changes, Keyring refuses listing or ending devices and
     * sessions, so the page goes without them.
     */
    public function edit(Request $request, DeviceManager $devices, Sessions $sessions, SessionAssurance $assurance): JsonResponse
    {
        $user = $request->user();
        $mustChangePassword = Keyring::requiresPasswordChange($user);

        return response()->json([
            'authenticators' => $user->keyring->all()
                ->reject(fn (Authenticator $authenticator) => $authenticator->isVirtual())
                ->map(fn (Authenticator $authenticator) => [
                    ...$authenticator->factor()->present($authenticator),
                    'isDefault' => $authenticator->is_default,
                ])
                ->values(),
            'enrollable' => Keyring::registered()
                ->filter(fn ($factor) => $factor instanceof Enrollable)
                ->map(fn ($factor) => $factor->key())
                ->values(),
            ...$mustChangePassword ? [] : [
                'devices' => $devices->list($request, $user),
                'sessions' => $sessions->list($request, $user),
            ],
            'activity' => self::activity($user),
            'assurance' => $assurance->level()->name,
            // Recovery codes and emailed codes don't count as one.
            'hasSecondFactor' => $user->keyring->hasSecondFactor(),
            // Who needs one: everyone, or where it's optional whoever may
            // take an admin role. Anyone else is offered one until they
            // skip it, and then goes without.
            'secondFactor' => match (true) {
                config('lanyard.optional_second_factor') !== true => 'required',
                ! $user->mayGoWithoutSecondFactor() => 'admin',
                $user->second_factor_skipped_at === null => 'offered',
                default => 'skipped',
            },
            'mustChangePassword' => $mustChangePassword,
        ]);
    }

    /**
     * Going on without a second factor, where the server makes one optional
     * (lanyard.optional_second_factor) and the person may take no admin
     * role: the hold lets them through from then on, until their sign-in
     * methods are reset (FactorReset). As adding one would, the answer says
     * where they were going when it sent them here ("continue"): an
     * invitation Lanyard kept while they were a guest, which lanyard/keyring
     * puts in for "second-factor-skipped", or else the page the hold sent
     * them from, such as an authorize request.
     */
    public function skipSecondFactor(Request $request, Detours $detours): Responsable
    {
        abort_unless(config('lanyard.optional_second_factor') === true, 404);

        $user = $request->user();

        abort_unless($user->mayGoWithoutSecondFactor(), 403, 'Anyone who may take an admin role needs a second factor.');

        $user->second_factor_skipped_at ??= now();
        $user->save();

        // Keyring hands that page back once the account meets what sent them
        // away, which it no longer has to. Its own checks stay: the same
        // person, within the hour, on this origin. The page still asks for
        // whatever it needs, as an app that wants two factors does.
        $saved = $request->session()->get(Detours::ENROLLMENT);

        if (is_array($saved)) {
            $request->session()->put(Detours::ENROLLMENT, Arr::except($saved, 'requirement'));
        }

        $continue = $detours->pull($request, Detours::ENROLLMENT);

        return Keyring::response(StatusResponse::class, status: 'second-factor-skipped', data: $continue === null ? [] : ['continue' => $continue]);
    }

    /**
     * Keyring's security log for the person, newest first, as a page shows
     * it: this page, and their page in the admin console.
     *
     * @return list<array<string, mixed>>
     */
    public static function activity(User $user): array
    {
        return array_values(Keyring::activity($user, 20)->map(fn (SecurityEvent $event) => [
            'id' => $event->id,
            'type' => $event->type,
            'severity' => $event->severity->value,
            'factor' => $event->factor,
            // What each entry has to say for itself ("Entry Types" in
            // Keyring's docs): the factors a sign in used, the method
            // that was added, why a session ended, what risk found...
            'meta' => Arr::only($event->meta ?? [], ['factors', 'name', 'count', 'remaining', 'reason', 'reasons', 'resource']),
            // Some entries name the device. The rest have the browser
            // they came from.
            'device' => $event->meta['device'] ?? Keyring::describeDevice($event->user_agent),
            'ip' => $event->ip,
            'at' => $event->created_at->toIso8601String(),
        ])->all());
    }
}
