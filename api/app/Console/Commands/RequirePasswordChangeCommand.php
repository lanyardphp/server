<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Keyring\KeyringManager;
use Lanyard\Admin\AdminRoles;

#[Signature('passwords:require-change
    {--reason= : Why, at most 500 characters: kept with each hold}
    {--force : Ask for them without asking first}')]
#[Description('Have everyone with a password choose a new one: from their next sign in, Keyring keeps each of them on the page that changes it until they have. For when the hashes leaked, as with a stolen dump of the database')]
final class RequirePasswordChangeCommand extends Command
{
    public function handle(KeyringManager $keyring): int
    {
        try {
            $reason = AdminRoles::reason((string) $this->option('reason'));
        } catch (ValidationException $refusal) {
            $this->components->error(str_replace('(reason)', '(--reason)', $refusal->validator->errors()->first()));

            return self::FAILURE;
        }

        if (! $this->option('force') && ! $this->confirm('Have everyone choose a new password when they next sign in?')) {
            $this->components->warn('Nobody was asked for a new password.');

            return self::FAILURE;
        }

        $count = 0;

        foreach (User::query()->lazyById() as $user) {
            $count += (int) $keyring->requirePasswordChange($user, $reason);
        }

        $this->components->info("Asked {$count} ".Str::plural('person', $count).' for a new password at their next sign in.');

        return self::SUCCESS;
    }
}
