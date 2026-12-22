<script setup lang="ts">
/** One term of an AppCard's list (<dl>) and what it says. */
const { term } = defineProps<{ term: string }>();
</script>

<template>
    <div
        class="grid grid-cols-[minmax(120px,36%)_1fr] items-start gap-x-4 gap-y-1.5 border-t border-hairline px-5 py-3 text-[13.5px]"
    >
        <dt class="text-muted-ink">{{ term }}</dt>
        <dd class="min-w-0 text-soft"><slot /></dd>
    </div>
</template>
