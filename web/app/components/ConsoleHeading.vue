<script setup lang="ts">
/** A console page's heading, with what the page is for below it. */
const { title } = defineProps<{ title: string }>();
</script>

<template>
    <div class="flex flex-col gap-1.5">
        <h1 class="text-[34px] leading-[1.08]">{{ title }}</h1>
        <p
            v-if="$slots.default"
            class="max-w-[60ch] text-[15px] text-muted-ink"
        >
            <slot />
        </p>
    </div>
</template>
