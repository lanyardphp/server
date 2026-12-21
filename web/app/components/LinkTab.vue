<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

/**
 * One of a page's sections, as a link to its own URL that says with
 * aria-current whether it's the one open, underlined in Signal Blue when
 * it is. Goes in a LinkTabs.
 */
const { to, current } = defineProps<{
    to: RouteLocationRaw;
    current: boolean;
}>();
</script>

<template>
    <ULink
        raw
        :to="to"
        :active="current"
        :aria-current="current ? 'page' : undefined"
        class="-mb-px inline-flex h-11 items-center border-b-2 border-transparent px-0.5 text-sm font-medium text-soft hover:text-ink aria-[current=page]:border-signal aria-[current=page]:text-ink"
    >
        <slot />
    </ULink>
</template>
