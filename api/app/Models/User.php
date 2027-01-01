<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Keyring\Concerns\HasKeyring;
use Lanyard\Admin\AdminRoles;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property array<string, mixed>|null $profile_claims the standard profile claims besides the name (App\Lanyard\ProfileClaims)
 * @property Carbon|null $disabled_at when they were offboarded: they can't sign in while it's set
 * @property Carbon|null $second_factor_skipped_at when they chose to go on without a second factor, where one is optional
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasKeyring, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'profile_claims' => 'array',
            'disabled_at' => 'datetime',
            'second_factor_skipped_at' => 'datetime',
        ];
    }

    /**
     * Whether they may go without a second factor: only where the server
     * makes one optional (lanyard.optional_second_factor), and never while
     * they may take an admin role, active or not.
     */
    public function mayGoWithoutSecondFactor(): bool
    {
        return config('lanyard.optional_second_factor') === true
            && app(AdminRoles::class)->of((string) $this->getKey()) === [];
    }

    /** Whether they go without one: they may, and chose to rather than add one. */
    public function goesWithoutSecondFactor(): bool
    {
        return $this->second_factor_skipped_at !== null && $this->mayGoWithoutSecondFactor();
    }
}
