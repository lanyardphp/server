<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

/** A link inside running text: ink, underlined in a quiet grey that darkens on hover. */
const { to } = defineProps<{ to: RouteLocationRaw }>();
</script>

<template>
    <ULink
        raw
        :to="to"
        class="text-ink underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current dark:decoration-neutral-500"
    >
        <slot />
    </ULink>
</template>
