<script setup lang="ts">
/**
 * What a console page shows in place of what the server refused: someone
 * whose admin roles don't reach it (403), or nothing at the address (404).
 */
const { status } = defineProps<{ status: number }>();
</script>

<template>
    <ConsoleHeading v-if="status === 404" title="Not found">
        Nothing is at this address.
    </ConsoleHeading>
    <ConsoleHeading v-else-if="status === 403" title="You can’t open this page">
        It takes an admin role you don’t have.
    </ConsoleHeading>
    <ConsoleHeading v-else title="Something went wrong">
        Try again in a moment.
    </ConsoleHeading>
</template>
