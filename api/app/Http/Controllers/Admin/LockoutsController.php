<?php

namespace App\Http\Controllers\Admin;

use App\Admin\ConsoleAuthorizer;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Contracts\Events\Dispatcher;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Keyring\KeyringManager;
use Keyring\Models\FailureCount;
use Lanyard\Admin\Ability;
use Lanyard\Events\PersonChanged;

/**
 * The console's lockouts: who Keyring refuses a way of signing in for too
 * many failures in a row (its failure counts with a lock on them), from
 * browsers they haven't signed in from or from every browser. The lock a
 * few failures in a minute put on, and a risk response's, live in the
 * cache and can't be listed; a person's page shows their failures in a
 * row. An access admin over everything, or an owner, unlocks someone
 * through Keyring::unlock(), which lifts those locks too: a scope can't
 * bound whom an admin reaches, as one over a group adds anyone to it.
 *
 * @internal
 */
final class LockoutsController extends Controller
{
    public function __construct(private readonly ConsoleAuthorizer $authorizer, private readonly KeyringManager $keyring) {}

    public function index(Request $request): JsonResponse
    {
        $adminId = (string) $request->user()->getAuthIdentifier();
        $locks = $this->locks()->where('authenticatable_type', (new User)->getMorphClass())->orderBy('id')->get()->groupBy('authenticatable_id');
        $people = User::query()->whereKey($locks->keys()->all())->orderBy('name')->orderBy('id')->get();

        return response()->json([
            'people' => array_values($people->map(fn (User $person) => [
                'id' => (string) $person->id,
                'name' => $person->name,
                'email' => $person->email,
                'locks' => array_values($locks->get($person->id)->map(fn (FailureCount $count) => [
                    'factor' => $count->factor,
                    'everywhere' => $count->known_locked_at !== null,
                    'since' => ($count->locked_at ?? $count->known_locked_at)?->toIso8601String(),
                ])->sortBy('since')->values()->all()),
                'canUnlock' => $this->authorizer->allows($adminId, Ability::UnlockAccounts, onPerson: (string) $person->id),
            ])->all()),
        ]);
    }

    /**
     * Each way of signing in they've failed at in a row works again, from
     * the lock a few failures in a minute put on it in Keyring's cache to
     * the one at the cap, and a risk response's lock is lifted:
     * Keyring::unlock() for those that start a sign in, and again by name
     * for a second factor, which it leaves alone.
     */
    public function unlock(Request $request, string $person, Dispatcher $events): JsonResponse
    {
        $user = PeopleController::person($person);
        $factors = $this->factorsFailedAt($user);

        $this->keyring->unlock($user);

        foreach ($this->factorsFailedAt($user) as $factor) {
            if ($this->keyring->hasFactor($factor)) {
                $this->keyring->unlock($user, $factor);
            }
        }

        $events->dispatch(new PersonChanged(PersonChanged::UNLOCKED, (string) $user->id, (string) $request->user()->getAuthIdentifier(), ['factors' => $factors]));

        return response()->json(['message' => "{$user->name} can sign in again."]);
    }

    /** @return list<string> the kinds of sign-in method they've failed at in a row, by name */
    private function factorsFailedAt(User $user): array
    {
        return array_values($this->keyring->failureCountModel()::query()->ownedBy($user)->distinct()->orderBy('factor')->pluck('factor')->all());
    }

    /** @return Builder<FailureCount> */
    private function locks(): Builder
    {
        return $this->keyring->failureCountModel()::query()->where(fn (Builder $query) => $query->whereNotNull('locked_at')->orWhereNotNull('known_locked_at'));
    }
}
