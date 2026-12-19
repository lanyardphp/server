<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Carbon\CarbonImmutable;
use Keyring\Enums\Assurance;
use Lanyard\Access\AccessRequests;
use Lanyard\Access\Assignments;
use Lanyard\Access\ClientAccess;
use Lanyard\Access\Groups;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\Clients;
use Lanyard\Consent\Consents;
use Lanyard\Models\Client;
use Lanyard\Models\Stream;
use Lanyard\SecurityEvents\Streams;
use Lanyard\Signing\SigningKeys;
use Lanyard\Subjects\Subjects;
use Tests\Feature\Oidc\OidcTestCase;

/**
 * The console's apps list: every app with its kind, minimum level, who may
 * use it, how it hears that someone signed out and when someone last signed
 * in, a chip per kind, and beside it the access requests waiting for this
 * admin and the signing key. Agents is the same list of the apps known by
 * their metadata document, with how many people allowed each.
 */
class AppsListTest extends OidcTestCase
{
    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-11-27 10:00:00'));
        $this->owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
    }

    public function test_the_list_shows_every_app_with_what_an_admin_needs_to_know(): void
    {
        $clients = app(Clients::class);
        $finance = app(Groups::class)->create('finance', 'Finance', null);
        $payroll = $this->makeClient('Payroll', 'https://payroll.test', access: ClientAccess::Assigned);
        $clients->setMinimumAcr($payroll, 'aal2', null);
        app(Assignments::class)->assignGroup($payroll, $finance->name, null, null);
        app(Assignments::class)->assignPerson($payroll, $this->user->email, null, null);
        app(Streams::class)->setByOperator($payroll, Stream::POLL, null);
        $mobile = $this->makeClient('Mobile', 'https://mobile.test', public: true, secret: null, backchannelLogoutUri: null);
        $clients->setRefreshTokens($mobile, true);
        $agent = $this->agent();
        app(Consents::class)->remember((string) $this->user->id, $agent, null, ['openid']);
        $old = $this->makeClient('Old intranet', 'https://intranet.test');
        $this->travel(-2)->days();
        $clients->retire($old);
        $this->travel(2)->days();
        $this->travel(-30)->minutes();
        app(Subjects::class)->grant($this->client, $this->user);
        $this->travel(30)->minutes();

        $this->assertAppPage($this->console()->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('agents', false)
            ->assertJsonPath('kind', null)
            ->assertJsonPath('counts', ['all' => 5, 'confidential' => 2, 'public' => 1, 'retired' => 1, 'metadata-document' => 1])
            ->assertJsonPath('apps', [
                $this->row($this->client, 'App A', 'a.test', 'Confidential', access: 'Everyone', signals: 'Back-channel only', lastSignInAt: '2026-11-27T09:30:00+00:00'),
                $this->row($mobile, 'Mobile', 'mobile.test', 'Public, with PKCE', access: 'Everyone', signals: 'Refresh tokens only'),
                $this->row($old, 'Old intranet', 'intranet.test', 'Confidential', access: 'Nobody', signals: null, retiredAt: '2026-11-25T10:00:00+00:00'),
                $this->row($payroll, 'Payroll', 'payroll.test', 'Confidential', level: 'aal2', access: 'Finance, 1 person', signals: 'Stream on'),
                $this->row($agent, 'Research assistant', 'agent · agent.example', 'Metadata document', access: 'Asked per person · 1 allowed', signals: 'None'),
            ]);
    }

    public function test_each_chip_lists_only_its_kind(): void
    {
        $this->makeClient('Mobile', 'https://mobile.test', public: true, secret: null);
        $this->agent();
        app(Clients::class)->retire($this->makeClient('Old intranet', 'https://intranet.test'));

        foreach (['confidential' => ['App A'], 'public' => ['Mobile'], 'metadata-document' => ['Research assistant'], 'retired' => ['Old intranet']] as $kind => $names) {
            $this->assertAppPage($this->console()->getJson(route('admin.apps', ['kind' => $kind])), 'admin.apps')
                ->assertJsonPath('kind', $kind)
                ->assertJsonPath('counts.all', 4)
                ->assertJsonPath('apps', fn ($apps) => collect($apps)->pluck('name')->all() === $names);
        }

        $this->assertAppPage($this->console()->getJson(route('admin.apps', ['kind' => 'nonsense'])), 'admin.apps')
            ->assertJsonPath('kind', null)->assertJsonCount(4, 'apps');
    }

    public function test_with_no_apps_the_list_is_empty(): void
    {
        Client::query()->delete();

        $this->assertAppPage($this->console()->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('counts', ['all' => 0])->assertJsonPath('apps', []);
    }

    public function test_agents_lists_the_apps_known_by_their_metadata_document_with_how_many_allowed_each(): void
    {
        $agent = $this->agent();
        $consents = app(Consents::class);
        $consents->remember((string) $this->user->id, $agent, null, ['openid']);
        $consents->remember((string) $this->owner->id, $agent, null, ['openid']);
        $retired = $this->agent('https://old-agent.example/client.json');
        app(Clients::class)->retire($retired);

        $this->assertAppPage($this->console()->getJson(route('admin.agents')), 'admin.agents')
            ->assertJsonPath('agents', true)
            ->assertJsonPath('apps', [$this->row($agent, 'Research assistant', 'agent · agent.example', 'Metadata document', access: 'Asked per person · 2 allowed', signals: 'None')])
            ->assertJsonMissingPath('counts')
            ->assertJsonMissingPath('waiting');
    }

    public function test_waiting_for_you_lists_the_requests_waiting_for_a_decision_newest_first(): void
    {
        $this->requests();

        $this->assertAppPage($this->console()->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('waiting', [
                ['name' => 'Iris Lund', 'app' => 'Billing', 'at' => '2026-11-27T10:10:00+00:00'],
                ['name' => 'Iris Lund', 'app' => 'Wiki', 'at' => '2026-11-27T10:05:00+00:00'],
                ['name' => 'Dana Reyes', 'app' => 'Billing', 'at' => '2026-11-27T10:00:00+00:00'],
            ]);
    }

    public function test_an_access_admin_over_one_app_waits_only_for_its_requests(): void
    {
        $wiki = $this->requests();

        $this->assertAppPage($this->actingAs($this->activeAdmin(Role::AccessAdmin, RoleScope::client($wiki->id)))->withAssurance(Assurance::AAL2)->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('waiting', [
                ['name' => 'Iris Lund', 'app' => 'Wiki', 'at' => '2026-11-27T10:05:00+00:00'],
            ]);
    }

    public function test_the_signing_key_panel_says_which_key_signs_and_when_it_last_changed(): void
    {
        $this->assertAppPage($this->console()->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('signingKey.kid', app(SigningKeys::class)->current()->kid)
            ->assertJsonPath('signingKey.rotatedAt', null);

        app(SigningKeys::class)->rotate();

        $this->assertAppPage($this->console()->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('signingKey', [
                'kid' => app(SigningKeys::class)->current()->kid,
                'rotatedAt' => '2026-11-27T10:00:00+00:00',
            ]);
    }

    public function test_an_admin_who_may_register_apps_is_offered_add_app(): void
    {
        $this->assertAppPage($this->console()->getJson(route('admin.apps')), 'admin.apps')->assertJsonPath('canAddApp', true);
        $this->assertAppPage($this->console()->getJson(route('admin.apps.create')), 'admin.apps.create');
    }

    public function test_an_access_admin_is_not_offered_add_app_nor_let_in(): void
    {
        $accessAdmin = $this->activeAdmin(Role::AccessAdmin, RoleScope::everything());

        $this->assertAppPage($this->actingAs($accessAdmin)->withAssurance(Assurance::AAL2)->getJson(route('admin.apps')), 'admin.apps')
            ->assertJsonPath('canAddApp', false);
        $this->actingAs($accessAdmin)->withAssurance(Assurance::AAL2)->getJson(route('admin.apps.create'))->assertForbidden();
    }

    /** Billing and Wiki take requests: Dana asks for Billing at 10:00, Iris for Wiki at 10:05 and for Billing at 10:10. Wiki. */
    private function requests(): Client
    {
        $billing = $this->makeClient('Billing', 'https://billing.test', access: ClientAccess::Assigned);
        $wiki = $this->makeClient('Wiki', 'https://wiki.test', access: ClientAccess::Assigned);
        $requests = app(AccessRequests::class);
        $requests->setRequestable($billing, true, null);
        $requests->setRequestable($wiki, true, null);
        $dana = User::factory()->create(['name' => 'Dana Reyes']);
        $iris = User::factory()->create(['name' => 'Iris Lund']);
        $requests->request((string) $dana->id, $billing->id, 'Month end');
        $this->travel(5)->minutes();
        $requests->request((string) $iris->id, $wiki->id, null);
        $this->travel(5)->minutes();
        $requests->request((string) $iris->id, $billing->id, null);

        return $wiki;
    }

    /** @return array<string, mixed> */
    private function row(Client $client, string $name, ?string $host, string $kind, string $access, ?string $signals, string $level = 'aal1', ?string $lastSignInAt = null, ?string $retiredAt = null): array
    {
        return [
            'id' => $client->id,
            'name' => $name,
            'host' => $host,
            'kind' => $kind,
            'retired' => $retiredAt !== null,
            'retiredAt' => $retiredAt,
            'minimumLevel' => $level,
            'minimumRaised' => $level !== 'aal1',
            'access' => $access,
            'signals' => $signals,
            'lastSignInAt' => $lastSignInAt,
        ];
    }

    private function agent(string $id = 'https://agent.example/client.json'): Client
    {
        return Client::query()->forceCreate([
            'id' => $id,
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

    private function console(): static
    {
        return $this->actingAs($this->owner)->withAssurance(Assurance::AAL2);
    }

    private function activeAdmin(Role $role, RoleScope $scope): User
    {
        $admin = User::factory()->withSecondFactor()->create();
        $roles = app(AdminRoles::class);
        $roles->grant((string) $admin->id, $role, $scope, null);
        $roles->activate((string) $admin->id, $role, $scope, 240, 'Looking after the console');

        return $admin;
    }
}
