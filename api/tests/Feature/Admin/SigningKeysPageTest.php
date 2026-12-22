<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Events\TransactionBeginning;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Keyring\Enums\Assurance;
use Keyring\Models\Authenticator;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use Lanyard\Events\ProviderChanged;
use Lanyard\Models\SigningKey;
use Lanyard\Signing\SigningKeys;
use Lanyard\Signing\SigningKeyState;
use Tests\Feature\Oidc\OidcTestCase;

/**
 * The console's signing keys: each published key with its state, rotating
 * them and revoking a retired one. Every active role reads the page; only
 * an owner rotates or revokes, revoking with a verification from the last
 * five minutes, and each change is audited.
 */
class SigningKeysPageTest extends OidcTestCase
{
    private const string TABLE = 'lanyard_audit_events';

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-11-27 10:00:00'));
        $this->owner = $this->activeAdmin(Role::Owner, RoleScope::everything());
        DB::table(self::TABLE)->delete();
    }

    public function test_after_rotating_new_id_tokens_carry_the_former_next_keys_kid_and_the_retired_key_stays_published(): void
    {
        $retired = $this->kid(SigningKeyState::Current);
        $next = $this->kid(SigningKeyState::Next);
        $before = $this->jwksKids();
        SigningKey::query()->whereKey($next)->update(['created_at' => now()->subHour()]);

        $this->console()->postJson(route('admin.keys.rotate'))->assertOk();

        $idToken = $this->signedIn()->exchange($this->codeFor())->json('id_token');
        $this->assertSame($next, self::header($idToken)['kid']);
        $this->verify($idToken);
        $after = $this->jwksKids();
        $this->assertContains($retired, $after);
        $this->assertSame([$this->kid(SigningKeyState::Next)], array_values(array_diff($after, $before)), 'One new kid: the new next key');
        $this->assertSame([[(string) $this->owner->id, ProviderChanged::SIGNING_KEY_ROTATED, ['kid' => $next, 'retired_kid' => $retired, 'next_kid' => $this->kid(SigningKeyState::Next)]]], $this->audited());
    }

    public function test_a_rotation_is_refused_until_the_next_key_has_been_published_for_as_long_as_the_jwks_is_cached(): void
    {
        app(SigningKeys::class)->rotate();
        $current = $this->kid(SigningKeyState::Current);
        $published = $this->jwksKids();
        DB::table(self::TABLE)->delete();
        $this->travel(59)->minutes();

        $this->console()->postJson(route('admin.keys.rotate'))
            ->assertConflict()
            ->assertJsonPath('message', 'Not rotated: the next key was published 59 minutes ago, and relying parties may keep the key set they have for an hour. Rotate again in 1 minute.');
        $this->assertSame($current, $this->kid(SigningKeyState::Current));
        $this->assertSame($published, $this->jwksKids());
        $this->assertSame([], $this->audited());

        $this->travel(1)->minute();
        $this->console()->postJson(route('admin.keys.rotate'))->assertOk();
        $this->assertNotSame($current, $this->kid(SigningKeyState::Current));
    }

    /**
     * Another rotation that takes the lock first leaves a next key published
     * just now, which this one must not promote: it's refused as too soon,
     * by what it reads under the lock.
     */
    public function test_a_rotation_beaten_to_the_lock_by_another_is_refused_as_too_soon(): void
    {
        SigningKey::query()->whereKey($this->kid(SigningKeyState::Next))->update(['created_at' => now()->subHour()]);
        $racedNext = null;
        Event::listen(TransactionBeginning::class, function () use (&$racedNext) {
            $fromSigningKeys = in_array(SigningKeys::class, array_column(debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS), 'class'), true);

            if ($racedNext !== null || ! $fromSigningKeys) {
                return;
            }

            $racedNext = '';
            app(SigningKeys::class)->rotate();
            $racedNext = $this->kid(SigningKeyState::Next);
        });

        $this->console()->postJson(route('admin.keys.rotate'))
            ->assertConflict()
            ->assertJsonPath('message', 'Not rotated: the next key was published 0 seconds ago, and relying parties may keep the key set they have for an hour. Rotate again in 1 hour.');
        $this->assertNotSame($racedNext, $this->kid(SigningKeyState::Current));
    }

    public function test_the_page_lists_each_published_key_and_offers_an_owner_the_forms(): void
    {
        $first = $this->kid(SigningKeyState::Current);
        $this->travel(-1)->hours();
        app(SigningKeys::class)->rotate();
        $this->travel(1)->hours();
        $retiredAt = '2026-11-27T09:00:00+00:00';

        $this->assertAppPage($this->console()->getJson(route('admin.keys')), 'admin.keys')
            ->assertJsonPath('keys', [
                ['kid' => $this->kid(SigningKeyState::Current), 'state' => 'current', 'retiredAt' => null],
                ['kid' => $this->kid(SigningKeyState::Next), 'state' => 'next', 'retiredAt' => null],
                ['kid' => $first, 'state' => 'retired', 'retiredAt' => $retiredAt],
            ])
            ->assertJsonPath('canManage', true);

        foreach ([Role::AppAdmin, Role::AccessAdmin] as $role) {
            $this->flushSession();

            $this->assertAppPage($this->actingAs($this->activeAdmin($role, RoleScope::everything()))->withAssurance(Assurance::AAL2)->getJson(route('admin.keys')), 'admin.keys')
                ->assertJsonCount(3, 'keys')->assertJsonPath('canManage', false);
        }
    }

    public function test_only_an_owner_rotates_or_revokes(): void
    {
        app(SigningKeys::class)->rotate();
        $published = $this->jwksKids();
        $rows = $this->audited();

        foreach ([Role::AppAdmin, Role::AccessAdmin] as $role) {
            $this->flushSession();
            $admin = $this->activeAdmin($role, RoleScope::everything());

            $this->actingAs($admin)->withAssurance(Assurance::AAL2)->postJson(route('admin.keys.rotate'))->assertForbidden();
            $this->actingAs($admin)->withAssurance(Assurance::AAL2)->postJson(route('admin.keys.revoke', $this->kid(SigningKeyState::Retired)))->assertForbidden();
        }

        $this->assertSame($published, $this->jwksKids());
        $this->assertSame($rows, $this->audited());
    }

    public function test_revoking_a_retired_key_wants_a_verification_from_the_last_five_minutes_and_drops_it_from_the_jwks(): void
    {
        app(SigningKeys::class)->rotate();
        $retired = $this->kid(SigningKeyState::Retired);
        DB::table(self::TABLE)->delete();

        $this->console()->freshAt(now()->subMinutes(6))
            ->post(route('admin.keys.revoke', $retired))
            ->assertRedirect(route('keyring.confirm.challenge'));
        $this->assertContains($retired, $this->jwksKids());

        $this->console()->freshAt(now()->subMinutes(4))
            ->postJson(route('admin.keys.revoke', $retired))
            ->assertOk();
        $this->assertNotContains($retired, $this->jwksKids());
        $this->assertSame([[(string) $this->owner->id, ProviderChanged::SIGNING_KEY_REVOKED, ['kid' => $retired, 'state' => 'retired']]], $this->audited());
    }

    /**
     * The Nuxt app's revoke is answered 423 when the last verification is
     * too old; once the admin has verified, Keyring sends them back to the
     * page they were on, which the request came from.
     */
    public function test_a_revoke_that_wants_a_new_verification_brings_the_admin_back_to_the_keys_page_after_it(): void
    {
        app(SigningKeys::class)->rotate();
        $retired = $this->kid(SigningKeyState::Retired);
        $totp = Authenticator::query()->where('authenticatable_id', $this->owner->id)->sole();

        $this->console()->freshAt(now()->subMinutes(6))
            ->withHeader('Referer', url('/admin/keys'))
            ->postJson(route('admin.keys.revoke', $retired))
            ->assertStatus(423)
            ->assertJsonPath('redirect', route('keyring.confirm.challenge'));
        $this->assertSame(url('/admin/keys'), session('url.intended'));

        $this->postJson(route('keyring.confirm.verify', 'totp'), ['code' => $this->totpCode($totp)])->assertAccepted();
        $this->postJson(route('keyring.confirm.verify', 'password'), ['password' => 'password'])
            ->assertOk()
            ->assertJsonPath('redirect', url('/admin/keys'));
        $this->assertContains($retired, $this->jwksKids());
    }

    public function test_only_a_retired_key_is_revoked_in_the_console(): void
    {
        $published = $this->jwksKids();

        foreach ([SigningKeyState::Current, SigningKeyState::Next] as $state) {
            $this->console()->postJson(route('admin.keys.revoke', $this->kid($state)))->assertNotFound();
        }
        $this->console()->postJson(route('admin.keys.revoke', 'no-such-kid'))->assertNotFound();

        $this->assertSame($published, $this->jwksKids());
        $this->assertSame([], $this->audited());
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

    private function kid(SigningKeyState $state): string
    {
        return SigningKey::query()->where('state', $state)->latest('retired_at')->firstOrFail()->kid;
    }

    /** @return list<string> */
    private function jwksKids(): array
    {
        return array_column($this->getJson('/oauth/jwks')->json('keys'), 'kid');
    }

    /** @return list<array{string|null, string, array<string, mixed>}> each signing key row's actor, action and details */
    private function audited(): array
    {
        return DB::table(self::TABLE)->whereIn('action', [ProviderChanged::SIGNING_KEY_ROTATED, ProviderChanged::SIGNING_KEY_REVOKED])->orderBy('id')->get()
            ->map(fn (object $row) => [$row->actor_id, $row->action, json_decode((string) $row->details, true)])
            ->all();
    }

    /** @return array<string, mixed> */
    private static function header(string $jwt): array
    {
        return json_decode(base64_decode(strtr(explode('.', $jwt)[0], '-_', '+/')), true);
    }
}
