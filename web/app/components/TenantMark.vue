<script setup lang="ts">
/**
 * Whose sign-in this is, on the pages people see: an initial tile and the
 * server's name. The admin shows Lanyard's own mark instead.
 */
const { name } = defineProps<{ name: string }>();
</script>

<template>
    <div class="flex items-center gap-2.5">
        <span
            aria-hidden="true"
            class="grid size-8 shrink-0 place-items-center rounded-[9px] bg-ink text-[15px] font-semibold text-paper"
        >
            {{ name.charAt(0).toUpperCase() }}
        </span>
        <span class="text-base font-semibold">{{ name }}</span>
    </div>
</template>
