<script setup lang="ts">
/** An inset card's heading: an h2, or an h3 inside a section of its own. */
const { as = 'h2' } = defineProps<{ as?: 'h2' | 'h3' }>();
</script>

<template>
    <component :is="as" class="text-sm font-medium text-ink">
        <slot />
    </component>
</template>
