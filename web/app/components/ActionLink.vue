<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

/** A way off one of Lanyard's pages, under its buttons: a centred link as tall as a button. */
const { to } = defineProps<{ to: RouteLocationRaw }>();
</script>

<template>
    <ULink
        raw
        :to="to"
        class="flex min-h-11 items-center justify-center rounded-field text-sm font-medium text-link underline underline-offset-[3px] hover:text-ink"
    >
        <slot />
    </ULink>
</template>
