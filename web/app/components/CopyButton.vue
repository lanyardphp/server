<script setup lang="ts">
/**
 * A small "Copy" button that says "Copied" for a moment after copying, or
 * "Select to copy" when the browser refuses the clipboard. `label` names
 * what it copies for screen readers ("Copy client ID").
 */
const { value, label } = defineProps<{ value: string; label?: string }>();

const said = ref<'Copy' | 'Copied' | 'Select to copy'>('Copy');
let reset: ReturnType<typeof setTimeout> | undefined;

async function copy() {
    try {
        await navigator.clipboard.writeText(value);
        said.value = 'Copied';
    } catch {
        said.value = 'Select to copy';
    }

    clearTimeout(reset);
    reset = setTimeout(() => (said.value = 'Copy'), 1500);
}

onBeforeUnmount(() => clearTimeout(reset));
</script>

<template>
    <UButton
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        aria-live="polite"
        class="bg-ground text-[13px] text-soft hover:bg-ground hover:text-ink"
        @click="copy"
    >
        {{ said }}
        <span v-if="label" class="sr-only"> {{ label }}</span>
    </UButton>
</template>
