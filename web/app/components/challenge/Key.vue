<script setup lang="ts">
import type { Challenge } from '@entity/keyring/vue-headless';

/**
 * A passkey or a security key: the browser is asked straight away, and the
 * button is there if its prompt was dismissed.
 */
const { challenge } = defineProps<{ challenge: Challenge }>();

onMounted(() => challenge.verifyKey());
</script>

<template>
    <div class="grid gap-4 text-center">
        <InputError
            v-if="challenge.form.errors.credential"
            :message="challenge.form.errors.credential"
        />
        <UButton
            block
            :disabled="challenge.form.processing"
            @click="challenge.verifyKey()"
        >
            <Spinner v-if="challenge.form.processing" />
            Try again
        </UButton>
    </div>
</template>
