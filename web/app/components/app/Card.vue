<script setup lang="ts">
/** A paper card on an app's page, named by its heading; its terms go in AppRow. */
const { title } = defineProps<{ title: string }>();
</script>

<template>
    <section
        :aria-label="title"
        class="min-w-0 rounded-card border border-line bg-paper"
    >
        <div class="flex items-center justify-between gap-3 px-5 py-4">
            <h2 class="text-[19px]">{{ title }}</h2>
            <slot name="aside" />
        </div>
        <slot />
    </section>
</template>
