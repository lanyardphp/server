<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Keyring\Enums\Assurance;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\Role;
use Lanyard\Admin\RoleScope;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The confirm page says when it's the admin console asking again (props.for
 * "console"): its pages want a verification from the last 15 minutes. Any
 * other confirm keeps its own reason (null).
 */
class ConsoleConfirmTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_console_asking_again_names_the_console(): void
    {
        $this->actingAs($this->activeAdmin())->withAssurance(Assurance::AAL2)->freshAt(now()->subMinutes(16))
            ->getJson(route('admin.home'), ['Referer' => url('/admin/apps')])
            ->assertStatus(423);

        $this->assertKeyringPage($this->getJson(route('keyring.confirm.challenge')), 'confirm')
            ->assertJsonPath('props.for', 'console')
            ->assertJsonPath('props.app', null);
    }

    public function test_the_security_page_asking_again_doesnt_name_the_console(): void
    {
        $this->actingAs($this->activeAdmin())->withAssurance(Assurance::AAL2)->freshAt(now()->subMinutes(16))
            ->getJson(route('security.edit'), ['Referer' => url('/settings/security')])
            ->assertStatus(423);

        $this->assertKeyringPage($this->getJson(route('keyring.confirm.challenge')), 'confirm')
            ->assertJsonPath('props.for', null);
    }

    /** @return array<string, array{string, ?string}> */
    public static function comingBackTo(): array
    {
        return [
            'a console page' => ['/admin/people/1?tab=sessions', 'console'],
            'the console’s data, loaded as a page' => ['/api/admin/apps', 'console'],
            'a page that only starts like it' => ['/administrators', null],
            'the console of another site' => ['https://elsewhere.example/admin', null],
        ];
    }

    #[DataProvider('comingBackTo')]
    public function test_it_goes_by_the_page_the_confirm_comes_back_to(string $intended, ?string $for): void
    {
        $this->actingAs($this->activeAdmin())->withAssurance(Assurance::AAL2)
            ->withSession(['url.intended' => $intended]);

        $this->assertKeyringPage($this->getJson(route('keyring.confirm.challenge')), 'confirm')
            ->assertJsonPath('props.for', $for);
    }

    private function activeAdmin(): User
    {
        $admin = User::factory()->withSecondFactor()->create();
        $roles = app(AdminRoles::class);
        $roles->grant((string) $admin->id, Role::Owner, RoleScope::everything(), null);
        $roles->activate((string) $admin->id, Role::Owner, RoleScope::everything(), 240, 'Looking after the console');

        return $admin;
    }
}
