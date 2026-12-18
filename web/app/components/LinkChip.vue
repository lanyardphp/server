<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

/**
 * One of a list's filters, as a link to its own URL that says with
 * aria-current whether it's the one open, so the back button and a shared
 * link land on the same view. Goes in a LinkChips.
 */
const { to, current, count } = defineProps<{
    to: RouteLocationRaw;
    current: boolean;
    count?: number;
}>();
</script>

<template>
    <ULink
        raw
        :to="to"
        :active="current"
        :aria-current="current ? 'page' : undefined"
        class="group inline-flex h-8 items-center gap-2 rounded-full border border-line bg-paper px-3 text-[13px] font-medium text-soft hover:text-ink aria-[current=page]:border-signal aria-[current=page]:text-ink aria-[current=page]:inset-ring aria-[current=page]:inset-ring-signal"
    >
        <slot />
        <span
            v-if="count !== undefined"
            class="font-mono text-xs text-muted-ink group-aria-[current=page]:text-link"
        >
            {{ count }}
        </span>
    </ULink>
</template>
