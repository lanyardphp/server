<?php

namespace App\Http\Controllers\Admin;

use App\Admin\ConsoleAuthorizer;
use App\Http\Controllers\Controller;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Lanyard\Admin\Ability;
use Lanyard\Http\Controllers\JwksController;
use Lanyard\Models\SigningKey;
use Lanyard\Signing\SigningKeys;
use Lanyard\Signing\SigningKeyState;

/**
 * The console's signing keys: each key in the JWKS with its state. An owner
 * rotates them (the next key, already published, signs from then on) and
 * revokes a retired one; the current and next keys are revoked from the
 * shell (lanyard:keys:revoke), where a leak is handled. A rotation waits
 * until the next key has been published for as long as relying parties may
 * cache the JWKS, so none of them rejects tokens it signs.
 *
 * @internal
 */
final class SigningKeysController extends Controller
{
    public function __construct(private readonly SigningKeys $keys) {}

    public function index(Request $request, ConsoleAuthorizer $authorizer): JsonResponse
    {
        return response()->json([
            'keys' => $this->keys->published()->values()->map(fn (SigningKey $key) => [
                'kid' => $key->kid,
                'state' => $key->state->value,
                'retiredAt' => $key->retired_at?->toIso8601String(),
            ]),
            'canManage' => $authorizer->allows((string) $request->user()->getAuthIdentifier(), Ability::ManageSigningKeys),
        ]);
    }

    /** A rotation too soon is refused with a 409, saying when it may happen. */
    public function rotate(Request $request): JsonResponse
    {
        $next = SigningKey::query()->where('state', SigningKeyState::Next)->first();
        $safeAt = $next?->created_at->addSeconds(JwksController::MAX_AGE_SECONDS);

        if ($safeAt?->isFuture()) {
            return response()->json(['message' => sprintf(
                'Not rotated: the next key was published %s, and relying parties may keep the key set they have for an hour. Rotate again in %s.',
                $next->created_at->diffForHumans(),
                now()->diffForHumans($safeAt, CarbonInterface::DIFF_ABSOLUTE, parts: 2),
            )], 409);
        }

        $this->keys->rotate((string) $request->user()->getAuthIdentifier());

        return response()->json(['message' => 'Rotated. The key that was next signs from now on.']);
    }

    public function revoke(Request $request, string $kid): JsonResponse
    {
        $key = SigningKey::query()->where('state', SigningKeyState::Retired)->findOrFail($kid);

        $this->keys->revoke($key->kid, (string) $request->user()->getAuthIdentifier());

        return response()->json(['message' => 'Revoked. The key is no longer published.']);
    }
}
