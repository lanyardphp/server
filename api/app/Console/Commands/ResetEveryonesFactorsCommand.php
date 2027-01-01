<?php

namespace App\Console\Commands;

use App\Models\User;
use App\People\FactorReset;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Keyring\Factors\Password;
use Keyring\KeyringManager;
use Lanyard\Admin\AdminRoles;

#[Signature('factors:reset-everyone
    {factors* : The kinds of method to remove: totp and recovery after APP_KEY leaked, since it encrypted their secrets}
    {--reason= : Why, at most 500 characters: kept in the audit log}
    {--force : Remove them without asking first}')]
#[Description('Remove these kinds of sign-in method from everyone who has one, as factors:reset removes all of one person\'s: each of them is signed out everywhere first, and each reset is written to the audit log with no one named as doing it')]
final class ResetEveryonesFactorsCommand extends Command
{
    public function handle(FactorReset $reset, KeyringManager $keyring): int
    {
        /** @var list<string> $kinds */
        $kinds = array_values(array_unique($this->argument('factors')));

        foreach ($kinds as $kind) {
            if ($kind === Password::KEY || ! $keyring->hasFactor($kind)) {
                $this->components->error("There is no sign-in method \"{$kind}\" to remove. The password always stays.");

                return self::FAILURE;
            }
        }

        try {
            $reason = AdminRoles::reason((string) $this->option('reason'));
        } catch (ValidationException $refusal) {
            $this->components->error(str_replace('(reason)', '(--reason)', $refusal->validator->errors()->first()));

            return self::FAILURE;
        }

        $named = implode(' and ', $kinds);

        if (! $this->option('force') && ! $this->confirm("Remove {$named} from everyone who has one, and sign each of them out everywhere?")) {
            $this->components->warn('Nothing was removed.');

            return self::FAILURE;
        }

        $holders = $keyring->authenticatorModel()::query()
            ->where('authenticatable_type', (new User)->getMorphClass())
            ->whereIn('factor', $kinds)
            ->distinct()
            ->pluck('authenticatable_id');
        $count = 0;

        foreach (User::query()->whereKey($holders)->lazyById() as $user) {
            $reset->reset($user, null, $reason, $kinds);
            $count++;
        }

        $this->components->info("Removed {$named} from {$count} ".Str::plural('person', $count).', and signed each of them out everywhere.');
        $this->line('  Whoever has none left is asked to add a second factor when they next sign in, with their password.');

        return self::SUCCESS;
    }
}
