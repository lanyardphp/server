<script setup lang="ts">
// follow() goes by this name: a path only this page claims is Laravel's.
definePageMeta({ name: 'not-found' });
useHead({ title: 'Page not found' });

const session = await useSession();
</script>

<template>
    <InteractionLayout :tenant="session.name" title="Page not found">
        <template #lead>
            <p>Nothing is at this address.</p>
        </template>

        <ActionLink to="/">Go to the start page</ActionLink>
    </InteractionLayout>
</template>
