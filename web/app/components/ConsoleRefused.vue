<script setup lang="ts">
/**
 * What a console page shows in place of what the server refused: someone
 * whose admin roles don't reach it (403), or nothing at the address (404).
 * The document's title says the same, not the page it refused.
 */
const { status } = defineProps<{ status: number }>();

const refusal = computed(() => {
    if (status === 404) {
        return { title: 'Not found', text: 'Nothing is at this address.' };
    }

    if (status === 403) {
        return {
            title: 'You can’t open this page',
            text: 'It takes an admin role you don’t have.',
        };
    }

    return { title: 'Something went wrong', text: 'Try again in a moment.' };
});

useHead({ title: () => refusal.value.title });
</script>

<template>
    <ConsoleHeading :title="refusal.title">{{ refusal.text }}</ConsoleHeading>
</template>
