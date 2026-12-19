<script setup lang="ts">
import type { SignInAlert } from '~/types/api';

/**
 * "Was this you?": what Keyring noticed since this account last signed in
 * here, shown once after the sign in that brought it.
 */
const { alerts } = defineProps<{ alerts: SignInAlert[] }>();

// The entry types in keyring.security_log.alerts.
const alertText: Record<string, string> = {
    second_factor_failed:
        'Someone entered your password but failed the second step',
    device_reported:
        'A device was signed out from a “this wasn’t me” link in an email',
    email_change_reverted: 'A change to your email address was undone',
    clone_suspected: 'One of your security keys looked like a copy',
    remember_me_reused:
        'A “remember me” cookie was used twice, so that session was ended',
};
</script>

<template>
    <UAlert role="alert" icon="i-lucide-triangle-alert" title="Was this you?">
        <template #description>
            <ul class="list-disc pl-4">
                <li v-for="alert in alerts" :key="`${alert.type}:${alert.at}`">
                    {{ alertText[alert.type] ?? alert.type }} ({{ alert.ip }},
                    {{ ago(alert.at) }})
                </li>
            </ul>
            <p class="mt-2">
                If not,
                <ULink raw to="/settings/security" class="underline"
                    >check your devices and change your password</ULink
                >.
            </p>
        </template>
    </UAlert>
</template>
