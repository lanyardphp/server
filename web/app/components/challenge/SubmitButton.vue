<script setup lang="ts">
import type { Challenge } from '@entity/keyring/vue-headless';

/** The challenge form's button, busy while the answer is checked. */
const { challenge, disabled = false } = defineProps<{
    challenge: Challenge;
    /** Until the answer is complete. */
    disabled?: boolean;
}>();
</script>

<template>
    <UButton
        type="submit"
        block
        :disabled="disabled || challenge.form.processing"
    >
        <Spinner v-if="challenge.form.processing" />
        <slot />
    </UButton>
</template>
