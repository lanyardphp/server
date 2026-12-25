<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Session\ArraySessionHandler;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\DB;
use Keyring\Enums\Assurance;
use Keyring\Models\Authenticator;
use Keyring\Models\SecurityEvent;
use Keyring\Sessions\Sessions;
use Lanyard\Access\ClientAccess;
use Lanyard\Access\Groups;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\ClientRegistrations;
use Lanyard\Clients\Clients;
use Lanyard\Models\Client;
use Lanyard\Subjects\Subjects;
use Tests\TestCase;

/**
 * The console's reports, each a tab of one page that every active role
 * reads: who can sign in with a second factor or a passkey, by kind; who
 * hasn't been seen in 90 days (a sign in at an app, a request in a session
 * or a sign in here); and each app's sign ins. Offboarded people are left
 * out. The fixture's answers are known: seven people who can sign in, one
 * offboarded, three apps that count and two that don't.
 */
class ReportsTest extends TestCase
{
    use RefreshDatabase;

    private const string JOINED = '2026-06-01T09:00:00+00:00';

    private const string NOW = '2026-12-23 10:00:00';

    private User $sam;

    private User $dana;

    private User $lee;

    private User $ola;

    private User $ali;

    private User $noor;

    private User $bo;

    private Client $payroll;

    private Client $portal;

    private Client $wiki;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse(self::JOINED));
        $person = fn (string $name, string $email) => User::factory()->create(['name' => $name, 'email' => $email]);
        $this->sam = $person('Sam Okafor', 'sam@example.com');
        $this->dana = $person('Dana Reyes', 'dana@example.com');
        $this->lee = $person('Lee Chen', 'lee@example.com');
        $this->ola = $person('Ola Bello', 'ola@example.com');
        $this->ali = $person('Ali Haidari', 'ali@example.com');
        $this->noor = $person('Noor Aziz', 'noor@example.com');
        $this->bo = $person('Bo Lindqvist', 'bo@example.com');
        $kim = $person('Kim Park', 'kim@example.com');

        // Second factors and passkeys, confirmed; Ali's count for nothing.
        foreach ([$this->sam, $this->dana, $this->bo, $kim] as $owner) {
            Authenticator::factory()->totp()->for($owner, 'authenticatable')->create();
        }
        Authenticator::factory()->passkey()->for($this->dana, 'authenticatable')->create();
        Authenticator::factory()->securityKey()->for($this->lee, 'authenticatable')->create();
        Authenticator::factory()->totp()->unconfirmed()->for($this->ali, 'authenticatable')->create();
        Authenticator::factory()->emailCode()->for($this->ali, 'authenticatable')->create();
        Authenticator::factory()->recoveryCodes()->for($this->ali, 'authenticatable')->create();
        Authenticator::factory()->sso()->for($this->ali, 'authenticatable')->create();

        $this->payroll = $this->client('Payroll');
        $this->portal = $this->client('Old portal');
        $this->wiki = $this->client('Wiki');
        $intranet = $this->client('Intranet');
        $this->agent();

        $this->at('-200 days', fn () => app(Subjects::class)->grant($this->portal, $this->ali));
        // Ola, Lee and Dana each have an older entry in the source that
        // shows them active, outside the 90 days, and Dana one in another
        // source too: only the latest across them counts.
        $this->at('-200 days', function () {
            $this->event($this->ola, 'signed_in');
            $this->signedInAt($this->lee);
            $this->signedInAt($this->dana);
        });
        $this->at('-180 days', fn () => app(Subjects::class)->grant($this->portal, $this->dana));
        $this->at('-150 days', function () use ($intranet) {
            app(Clients::class)->retire($this->portal);
            app(Clients::class)->retire($intranet);
        });
        $this->at('-120 days', fn () => app(Subjects::class)->grant($this->payroll, $this->ali));
        $this->at('-90 days -1 minute', fn () => $this->event($this->ali, 'signed_in'));
        // A session's latest request exactly 90 days ago still counts.
        $this->at('-90 days', fn () => $this->signedInAt($this->lee));
        $this->at('-30 days', fn () => $kim->forceFill(['disabled_at' => now()])->save());
        $this->at('-10 days', fn () => app(Subjects::class)->grant($this->payroll, $this->dana));
        $this->at('-2 days', fn () => $this->event($this->ola, 'signed_in'));
        $this->at('-1 day', function () use ($kim) {
            $this->event($kim, 'signed_in');
            // Noor failed at a factor, and only someone else by her ID signed in.
            $this->event($this->noor, 'factor_failed');
            $this->event($this->noor, 'signed_in', type: 'App\Models\Admin');
            DB::table(config('keyring.sessions.table'))->insert([
                'id' => str_repeat('n', 40), 'user_id' => (string) $this->noor->id, 'user_type' => 'other:admins', 'guard' => 'web',
                'authenticated_at' => now()->getTimestamp(), 'last_activity_at' => now()->getTimestamp(), 'expires_at' => now()->addDay()->getTimestamp(),
            ]);
        });
        $this->at('-1 hour', fn () => $this->event($this->sam, 'signed_in'));

        $this->travelTo(CarbonImmutable::parse(self::NOW));
        app(AdminRoles::class)->grant((string) $this->sam->id, Role::Owner, RoleScope::everything(), null);
        app(AdminRoles::class)->activate((string) $this->sam->id, Role::Owner, RoleScope::everything(), 60, 'Reading the reports');
    }

    public function test_mfa_adoption_counts_who_can_sign_in_with_a_confirmed_second_factor_or_passkey_by_kind(): void
    {
        $mfa = [
            'tab' => 'mfa',
            'mfa' => [
                'people' => 7,
                'withSecondFactor' => 4,
                'kinds' => [['factor' => 'totp', 'people' => 3], ['factor' => 'passkey', 'people' => 1], ['factor' => 'security-key', 'people' => 1]],
            ],
            'inactive' => null,
            'apps' => null,
        ];

        $this->assertAppPage($this->console()->getJson(route('admin.reports')), 'admin.reports')->assertExactJson($mfa);
        $this->console()->getJson(route('admin.reports', ['tab' => 'mfa']))->assertExactJson($mfa);
        $this->console()->getJson(route('admin.reports', ['tab' => 'nonsense']))->assertExactJson($mfa);
    }

    public function test_inactive_accounts_are_those_unseen_in_90_days_never_seen_first_then_the_longest_unseen(): void
    {
        $this->assertAppPage($this->console()->getJson(route('admin.reports', ['tab' => 'inactive'])), 'admin.reports')->assertExactJson([
            'tab' => 'inactive',
            'mfa' => null,
            'inactive' => [
                'days' => 90,
                'people' => 7,
                'active' => 4,
                'accounts' => [
                    $this->account($this->bo, null),
                    $this->account($this->noor, null),
                    $this->account($this->ali, '2026-09-24T09:59:00+00:00'),
                ],
                'logDays' => 180,
            ],
            'apps' => null,
        ]);
    }

    public function test_inactive_accounts_lists_the_100_unseen_longest(): void
    {
        $this->travelTo(CarbonImmutable::parse(self::JOINED));
        User::factory()->count(100)->sequence(fn ($sequence) => ['name' => sprintf('Zed %03d', $sequence->index)])->create();
        $this->travelTo(CarbonImmutable::parse(self::NOW));

        $inactive = $this->console()->getJson(route('admin.reports', ['tab' => 'inactive']))
            ->assertJsonPath('inactive.people', 107)
            ->assertJsonPath('inactive.active', 4)
            ->json('inactive.accounts');

        // Never seen, by name: Bo, Noor and the first 98 of them; Ali, seen once, and the last two are left out.
        $this->assertCount(100, $inactive);
        $this->assertSame(['Bo Lindqvist', 'Noor Aziz', 'Zed 000'], array_column(array_slice($inactive, 0, 3), 'name'));
        $this->assertSame('Zed 097', $inactive[99]['name']);
    }

    public function test_app_usage_lists_each_app_with_its_sign_ins_and_those_active_in_30_days(): void
    {
        $this->assertAppPage($this->console()->getJson(route('admin.reports', ['tab' => 'apps'])), 'admin.reports')->assertExactJson([
            'tab' => 'apps',
            'mfa' => null,
            'inactive' => null,
            'apps' => [
                'days' => 30,
                'apps' => [
                    // Retired, but signed in to: its history stays.
                    ['id' => $this->portal->id, 'name' => 'Old portal', 'retired' => true, 'people' => 2, 'active' => 0, 'firstSignInAt' => '2026-06-06T10:00:00+00:00', 'lastSignInAt' => '2026-06-26T10:00:00+00:00'],
                    ['id' => $this->payroll->id, 'name' => 'Payroll', 'retired' => false, 'people' => 2, 'active' => 1, 'firstSignInAt' => '2026-08-25T10:00:00+00:00', 'lastSignInAt' => '2026-12-13T10:00:00+00:00'],
                    ['id' => $this->wiki->id, 'name' => 'Wiki', 'retired' => false, 'people' => 0, 'active' => 0, 'firstSignInAt' => null, 'lastSignInAt' => null],
                ],
            ],
        ]);
    }

    public function test_an_agent_someone_signed_in_to_is_named_with_its_documents_host_beside_the_app_it_calls_itself(): void
    {
        // An agent names itself, here after a registered app.
        $agent = Client::query()->findOrFail('https://agent.example/client.json');
        $agent->forceFill(['name' => 'Payroll'])->save();
        app(Subjects::class)->grant($agent, $this->dana);

        $apps = $this->console()->getJson(route('admin.reports', ['tab' => 'apps']))->assertOk()->json('apps.apps');

        $this->assertSame([
            [$this->portal->id, 'Old portal'],
            [$this->payroll->id, 'Payroll'],
            [$agent->id, 'Payroll (agent.example)'],
            [$this->wiki->id, 'Wiki'],
        ], array_map(fn (array $app) => [$app['id'], $app['name']], $apps));
    }

    public function test_every_active_role_reads_them(): void
    {
        $staff = app(Groups::class)->create('staff', 'Staff', null);
        $admin = User::factory()->withSecondFactor()->create();
        app(AdminRoles::class)->grant((string) $admin->id, Role::AccessAdmin, RoleScope::group($staff->id), null);
        app(AdminRoles::class)->activate((string) $admin->id, Role::AccessAdmin, RoleScope::group($staff->id), 60, 'Reading the reports');

        $this->actingAs($admin)->withAssurance(Assurance::AAL2)->getJson(route('admin.reports', ['tab' => 'apps']))
            ->assertOk()
            ->assertJsonPath('apps.apps.1.name', 'Payroll');
    }

    private function console(): static
    {
        return $this->actingAs($this->sam)->withAssurance(Assurance::AAL2);
    }

    /** @return array{id: string, name: string, email: string, joinedAt: string, lastSeenAt: string|null} */
    private function account(User $person, ?string $lastSeenAt): array
    {
        return ['id' => (string) $person->id, 'name' => $person->name, 'email' => $person->email, 'joinedAt' => self::JOINED, 'lastSeenAt' => $lastSeenAt];
    }

    /** Runs $then at that long before now in the fixture (self::NOW). */
    private function at(string $before, callable $then): void
    {
        $this->travelTo(CarbonImmutable::parse(self::NOW)->modify($before));
        $then();
    }

    private function client(string $name): Client
    {
        $slug = strtolower(str_replace(' ', '-', $name));

        return app(Clients::class)->register(app(ClientRegistrations::class)->make(
            name: $name,
            redirectUris: ["https://{$slug}.test/callback"],
            access: ClientAccess::Everyone,
        ));
    }

    /** An agent known by its metadata document that nobody has signed in to. */
    private function agent(): void
    {
        Client::query()->forceCreate([
            'id' => 'https://agent.example/client.json',
            'name' => 'Research assistant',
            'secret' => null,
            'redirect_uris' => ['http://127.0.0.1/callback'],
            'post_logout_redirect_uris' => [],
            'grant_types' => ['authorization_code'],
            'scopes' => ['openid'],
            'access' => ClientAccess::Everyone,
            'first_party' => false,
            'metadata_document' => true,
        ]);
    }

    /** An entry in Keyring's security log about them, now. */
    private function event(User $person, string $kind, ?string $type = null): void
    {
        SecurityEvent::query()->create([
            'authenticatable_type' => $type ?? $person->getMorphClass(),
            'authenticatable_id' => $person->getKey(),
            'type' => $kind,
            'created_at' => now(),
        ]);
    }

    /** A session of theirs registered now, as signing in does; its latest request is now. */
    private function signedInAt(User $person): void
    {
        $request = Request::create('/');
        $request->setLaravelSession(new Store('elsewhere', new ArraySessionHandler(120)));

        app(Sessions::class)->start($request, $person, null, Assurance::AAL2);
    }
}
