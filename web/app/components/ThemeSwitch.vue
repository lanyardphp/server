<script setup lang="ts">
import type { Appearance } from '~/composables/useAppearance';

/**
 * Light, dark or the system's setting, as a pill of three icon buttons;
 * the pressed one fills ink. Three Tab stops in a named group, each saying
 * with aria-pressed whether it's on. The headers carry one named "Theme";
 * a page that repeats it gives its own a name of its own.
 */
const { label = 'Theme' } = defineProps<{ label?: string }>();

const { appearance, update } = useAppearance();

const options: { value: Appearance; icon: string; label: string }[] = [
    { value: 'light', icon: 'i-lucide-sun', label: 'Light' },
    { value: 'dark', icon: 'i-lucide-moon', label: 'Dark' },
    { value: 'system', icon: 'i-lucide-monitor', label: 'Follow system' },
];
</script>

<template>
    <div
        role="group"
        :aria-label="label"
        class="inline-flex rounded-full border border-line bg-paper p-0.5"
    >
        <button
            v-for="option in options"
            :key="option.value"
            type="button"
            :aria-label="option.label"
            :title="option.label"
            :aria-pressed="appearance === option.value"
            class="grid h-7 w-[30px] cursor-pointer place-items-center rounded-full text-soft transition-colors duration-150 hover:text-ink aria-pressed:bg-ink aria-pressed:text-paper"
            @click="update(option.value)"
        >
            <UIcon :name="option.icon" class="size-4" aria-hidden="true" />
        </button>
    </div>
</template>
