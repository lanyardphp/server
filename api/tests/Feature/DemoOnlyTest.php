<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

/**
 * The demo's accounts have published passwords, TOTP secrets and recovery
 * codes (README.md), and its two apps fixed client IDs: none of that exists
 * outside developing and testing (DatabaseSeeder::ENVIRONMENTS), where anyone
 * who read the README could sign in with it.
 */
class DemoOnlyTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, array{string}> */
    public static function elsewhere(): array
    {
        return ['production' => ['production'], 'staging' => ['staging']];
    }

    #[DataProvider('elsewhere')]
    public function test_the_demo_accounts_are_only_seeded_locally_and_under_test(string $environment)
    {
        $this->app['env'] = $environment;

        $this->assertThrows(
            fn () => $this->artisan('db:seed', ['--force' => true])->run(),
            RuntimeException::class,
            'only seeded with APP_ENV=local, testing, e2e.',
        );
        $this->assertSame(0, User::query()->count());
    }

    #[DataProvider('elsewhere')]
    public function test_the_welcome_page_only_shows_the_demo_accounts_locally_and_under_test(string $environment)
    {
        $this->app['env'] = $environment;

        $this->assertAppPage($this->getJson(route('home'))->assertOk(), 'home')
            ->assertJsonMissingPath('demoAccounts')
            ->assertExactJson([])
            ->assertDontSee(DatabaseSeeder::TOTP_SECRET, false)
            ->assertDontSee(DatabaseSeeder::RECOVERY_CODES[0], false);
    }

    #[DataProvider('elsewhere')]
    public function test_putting_the_demo_accounts_back_is_refused_before_anything_is_deleted(string $environment)
    {
        $this->seed(DatabaseSeeder::class);
        $users = User::query()->pluck('id');
        $this->app['env'] = $environment;

        $this->artisan('example:reset')->assertFailed();

        $this->assertEquals($users, User::query()->pluck('id'));
    }

    public function test_seeded_locally_the_two_factor_account_may_take_owner_with_none_active()
    {
        $this->app['env'] = 'local';
        $this->seed(DatabaseSeeder::class);

        $twoFactor = User::query()->where('email', '2fa@keyring.test')->sole();
        $roles = app(AdminRoles::class)->of((string) $twoFactor->getKey());

        $this->assertCount(1, $roles);
        $this->assertSame(Role::Owner, $roles[0]->role);
        $this->assertEquals(RoleScope::everything(), $roles[0]->scope);
        $this->assertNull($roles[0]->activeUntil);
        $this->assertDatabaseCount('lanyard_admin_roles', 1);
    }

    /** @return array<string, array{string}> */
    public static function underTest(): array
    {
        return ['the PHP tests' => ['testing'], 'the e2e app' => ['e2e']];
    }

    #[DataProvider('underTest')]
    public function test_seeded_under_test_nobody_may_take_an_admin_role(string $environment)
    {
        $this->app['env'] = $environment;
        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseCount('lanyard_admin_roles', 0);
    }

    public function test_seeding_registers_no_clients_and_the_oidc_config_knows_no_demo()
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseCount('lanyard_clients', 0);
        $this->assertSame([], preg_grep('/demo/', array_keys(config('lanyard'))));
    }
}
