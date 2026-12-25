<?php

namespace App\Http\Controllers\Admin;

use App\Admin\AppName;
use App\Http\Controllers\Controller;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Config\Repository;
use Illuminate\Database\DatabaseManager;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Keyring\KeyringManager;
use Keyring\Sessions\RegisteredSession;
use Keyring\Support\Duration;
use Lanyard\Clients\Clients;
use Lanyard\Lanyard;
use Lanyard\Models\Client;
use Lanyard\Reports\AppUsage;

/**
 * The console's reports, each a tab of one page that every active role
 * reads, and nothing but the open tab's is worked out. MFA adoption: who
 * can sign in with a confirmed second factor or passkey, and by kind.
 * Inactive accounts: who hasn't been seen in INACTIVE_DAYS, by a sign in
 * at an app (its grant), a request in one of their sessions (Keyring keeps
 * a session until it has ended) or a sign in here (Keyring's security log,
 * kept for its keep_for). App usage: AppUsage for every app someone signed
 * in to and every registered app. People offboarded are left out of the
 * first two: they can't sign in.
 *
 * @internal
 */
final class ReportsController extends Controller
{
    /** The tabs, by their query value; the first is the default. */
    private const array TABS = ['mfa', 'inactive', 'apps'];

    /**
     * What counts as a second factor, by Keyring's name for it: an emailed
     * code doesn't (whoever reads the inbox can reset the password too),
     * nor do recovery codes or a linked identity provider.
     */
    private const array SECOND_FACTORS = ['totp', 'passkey', 'security-key'];

    /** How long someone may go unseen before their account counts as inactive. */
    private const int INACTIVE_DAYS = 90;

    /** How many inactive accounts the report lists, those unseen longest first. */
    private const int SHOWN = 100;

    public function __construct(
        private readonly KeyringManager $keyring,
        private readonly DatabaseManager $db,
        private readonly Repository $config,
        private readonly AppUsage $usage,
        private readonly Clients $clients,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $tab = in_array($request->query('tab'), self::TABS, true) ? (string) $request->query('tab') : self::TABS[0];

        return response()->json([
            'tab' => $tab,
            'mfa' => $tab === 'mfa' ? $this->mfa() : null,
            'inactive' => $tab === 'inactive' ? $this->inactive() : null,
            'apps' => $tab === 'apps' ? $this->apps() : null,
        ]);
    }

    /** @return array{people: int, withSecondFactor: int, kinds: list<array{factor: string, people: int}>} */
    private function mfa(): array
    {
        $having = fn (array $factors) => $this->people()
            ->whereHas('authenticators', fn (Builder $query) => $query->whereNotNull('confirmed_at')->whereIn('factor', $factors))
            ->count();

        return [
            'people' => $this->people()->count(),
            'withSecondFactor' => $having(self::SECOND_FACTORS),
            'kinds' => array_map(fn (string $factor) => ['factor' => $factor, 'people' => $having([$factor])], self::SECOND_FACTORS),
        ];
    }

    /** @return array{days: int, people: int, active: int, accounts: list<array<string, string|null>>, logDays: int} */
    private function inactive(): array
    {
        $since = Date::now()->subDays(self::INACTIVE_DAYS);
        $seen = $this->lastSeen();
        $people = $this->people()->orderBy('name')->orderBy('id')->get(['id', 'name', 'email', 'created_at']);
        $lastSeen = fn (User $person) => $seen[$person->id] ?? null;
        // Never seen first, then whoever has gone unseen longest; by name between them.
        $inactive = $people->reject(fn (User $person) => $lastSeen($person)?->gte($since) === true)
            ->sortBy(fn (User $person) => $lastSeen($person)?->getTimestamp() ?? PHP_INT_MIN);

        return [
            'days' => self::INACTIVE_DAYS,
            'people' => $people->count(),
            'active' => $people->count() - $inactive->count(),
            'accounts' => array_values($inactive->take(self::SHOWN)->map(fn (User $person) => [
                'id' => (string) $person->id,
                'name' => $person->name,
                'email' => $person->email,
                'joinedAt' => $person->created_at?->toIso8601String(),
                'lastSeenAt' => $lastSeen($person)?->toIso8601String(),
            ])->all()),
            'logDays' => intdiv(Duration::seconds($this->config->get('keyring.security_log.keep_for')), 86400),
        ];
    }

    /**
     * Each person's latest sign of use, by their ID: the latest of their
     * grants' times (written in the clock's zone, as Subjects::grant() does),
     * their sessions' latest requests (Unix times, on Keyring's database
     * registry) and their sign ins in Keyring's security log.
     *
     * Every person's latest times are read into memory, a few rows each:
     * past tens of thousands of accounts, compare against the cutoff in each
     * query instead.
     *
     * @return array<int|string, CarbonInterface>
     */
    private function lastSeen(): array
    {
        $user = new User;
        $sources = [
            $this->db->table(Lanyard::table('grants'))->groupBy('user_id')
                ->selectRaw('user_id as id, max(updated_at) as at')->pluck('at', 'id')
                ->map(fn (string $at) => Date::parse($at)),
            $this->keyring->securityEventModel()::query()->toBase()
                ->where('type', 'signed_in')->where('authenticatable_type', $user->getMorphClass())->groupBy('authenticatable_id')
                ->selectRaw('authenticatable_id as id, max(created_at) as at')->pluck('at', 'id')
                ->map(fn (string $at) => Date::parse($at)),
        ];

        if ($this->config->get('keyring.sessions.driver') === 'database') {
            $sources[] = $this->db->connection($this->config->get('keyring.sessions.connection'))->table($this->config->get('keyring.sessions.table'))
                ->where('user_type', RegisteredSession::typeOf($user))->groupBy('user_id')
                ->selectRaw('user_id as id, max(last_activity_at) as at')->pluck('at', 'id')
                ->map(fn (int|string $at) => Date::createFromTimestamp((int) $at));
        }

        $seen = [];

        foreach ($sources as $source) {
            foreach ($source as $id => $at) {
                $seen[$id] = isset($seen[$id]) ? max($seen[$id], $at) : $at;
            }
        }

        return $seen;
    }

    /** @return array{days: int, apps: list<array<string, mixed>>} */
    private function apps(): array
    {
        $used = $this->usage->perClient();

        return [
            'days' => AppUsage::ACTIVE_DAYS,
            // Every registered app, and any other someone signed in to (a retired one, an agent), in the order Clients::all() lists them: by name.
            'apps' => array_values($this->clients->all()
                ->filter(fn (Client $client) => isset($used[$client->id]) || (! $client->revoked && ! $client->metadata_document))
                ->map(function (Client $client) use ($used) {
                    $app = $used[$client->id] ?? null;

                    return [
                        'id' => $client->id,
                        'name' => AppName::of($client),
                        'retired' => $client->revoked,
                        'people' => $app->people ?? 0,
                        'active' => $app->active ?? 0,
                        'firstSignInAt' => $app?->firstSignInAt->format(DATE_ATOM),
                        'lastSignInAt' => $app?->lastSignInAt->format(DATE_ATOM),
                    ];
                })->all()),
        ];
    }

    /** @return Builder<User> everyone who can sign in: not offboarded */
    private function people(): Builder
    {
        return User::query()->whereNull('disabled_at');
    }
}
