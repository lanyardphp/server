<script setup lang="ts">
/**
 * One line of a demo account, with a button to copy it. Long values wrap
 * at their spaces and hyphens, and only mid-word when a word can't fit.
 * `shown` is how it's shown, when that isn't how it's copied.
 */
const { label, value, shown } = defineProps<{
    label: string;
    value: string;
    shown?: string;
}>();
</script>

<template>
    <div class="flex items-center gap-3 py-1.5 pr-1.5 pl-4">
        <dt class="w-16 shrink-0 text-xs text-muted-ink sm:w-20">
            {{ label }}
        </dt>
        <dd class="flex min-w-0 flex-1 items-center gap-2">
            <span
                class="min-w-0 flex-1 font-mono text-[0.8125rem] wrap-anywhere whitespace-pre-line"
                >{{ shown ?? value }}</span
            >
            <CopyButton
                :value="value"
                :label="label.toLowerCase()"
                class="shrink-0"
            />
        </dd>
    </div>
</template>
