<script setup lang="ts">
/**
 * A plain bar for a share of some people: off-grey, with the share that is
 * verified or active in Signal Blue, and its count and percentage in words
 * beside it, so it never says anything by colour alone. Its label, if it
 * has one, goes in the slot.
 */
const { count, total } = defineProps<{ count: number; total: number }>();

const percent = computed(() =>
    total === 0 ? 0 : Math.round((count / total) * 100),
);
</script>

<template>
    <div data-report-bar class="flex flex-col gap-1.5">
        <div
            class="flex flex-wrap items-baseline justify-between gap-x-3 text-[13.5px]"
        >
            <span v-if="$slots.default" class="font-medium text-ink"
                ><slot />{{ ' ' }}</span
            >
            <span class="text-soft"
                >{{ count }} of {{ plural(total, 'person', 'people') }} ({{
                    percent
                }}%)</span
            >
        </div>
        <svg class="h-2 w-full" aria-hidden="true" focusable="false">
            <rect width="100%" height="100%" rx="4" class="fill-off" />
            <rect
                :width="`${percent}%`"
                height="100%"
                rx="4"
                class="fill-signal"
            />
        </svg>
    </div>
</template>
