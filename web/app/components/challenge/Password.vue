<script setup lang="ts">
import type { Challenge } from '@entity/keyring/vue-headless';

const { challenge } = defineProps<{ challenge: Challenge }>();
</script>

<template>
    <form class="grid gap-6" @submit.prevent="challenge.submit()">
        <Field label="Password" :error="challenge.form.errors.password">
            <PasswordInput
                id="password"
                v-model="challenge.form.password"
                class="w-full"
                autocomplete="current-password"
                autofocus
                required
            />
        </Field>
        <ChallengeSubmitButton :challenge="challenge">
            Continue
        </ChallengeSubmitButton>
    </form>
</template>
