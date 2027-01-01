<?php

namespace App\Console\Commands;

use App\Models\User;
use App\People\FactorReset;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Validation\ValidationException;
use Lanyard\Contracts\People;

#[Signature('factors:reset
    {email : Who, by the address they sign in with}
    {--reason= : Why, at most 500 characters: kept in the audit log}')]
#[Description('Remove every sign-in method but the password of someone who lost their second factor, and sign them out everywhere: their next sign in asks for a new second factor. Written to the audit log with no one named as doing it')]
final class ResetFactorsCommand extends Command
{
    public function handle(FactorReset $reset, People $people): int
    {
        $email = (string) $this->argument('email');
        $user = $people->findByLogin($email);

        if (! $user instanceof User) {
            $this->components->error("Nobody signs in as \"{$email}\".");

            return self::FAILURE;
        }

        try {
            $kinds = $reset->reset($user, null, (string) $this->option('reason'));
        } catch (ValidationException $refusal) {
            foreach ($refusal->errors() as $messages) {
                foreach ($messages as $message) {
                    $this->components->error(str_replace('(reason)', '(--reason)', $message));
                }
            }

            return self::FAILURE;
        }

        $this->components->info("Every sign-in method of \"{$email}\" but the password is gone, and they're signed out everywhere.");
        $this->line('  Removed: '.($kinds === [] ? 'nothing, they had only a password' : implode(', ', $kinds)).'.');
        $this->line('  They sign in with their password and are asked to add a second factor. Check who is asking first: whoever has the password can.');

        return self::SUCCESS;
    }
}
