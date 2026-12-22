<script setup lang="ts">
/**
 * A table on paper with hairline rules. It scrolls sideways inside a
 * labelled region rather than widening the page, and the region takes
 * keyboard focus so it can be scrolled without a mouse.
 */
const { label } = defineProps<{ label: string }>();
</script>

<template>
    <div
        role="region"
        :aria-label="label"
        tabindex="0"
        class="relative overflow-x-auto rounded-card border border-line bg-paper"
    >
        <table
            class="w-full border-collapse text-[13.5px] text-soft [&_td]:border-b [&_td]:border-hairline [&_td]:px-3.5 [&_td]:py-3 [&_th]:border-b [&_th]:border-hairline [&_th]:bg-ground-2 [&_th]:px-3.5 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-muted-ink [&_tr:last-child_td]:border-b-0"
        >
            <slot />
        </table>
    </div>
</template>
