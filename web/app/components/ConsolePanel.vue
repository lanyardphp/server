<script setup lang="ts">
/** A grey panel named by its heading, as the Main artboard's "Waiting for you". */
const { title } = defineProps<{ title: string }>();
</script>

<template>
    <section
        :aria-label="title"
        class="flex flex-col gap-3 rounded-panel border border-line bg-ground-2 px-5.5 py-5"
    >
        <div class="flex items-baseline justify-between gap-3">
            <h2 class="text-xl">{{ title }}</h2>
            <slot name="aside" />
        </div>
        <slot />
    </section>
</template>
