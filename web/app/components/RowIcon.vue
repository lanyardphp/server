<script setup lang="ts">
/** A list row's icon, on a small raised disc. */
const { name } = defineProps<{ name: string }>();
</script>

<template>
    <span
        class="flex size-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-ground-2 text-muted-ink"
    >
        <UIcon :name="name" class="size-4" aria-hidden="true" />
    </span>
</template>
