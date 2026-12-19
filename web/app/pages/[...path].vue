<script setup lang="ts">
// follow() goes by this name: a path only this page claims is Laravel's.
definePageMeta({ name: 'not-found' });
useHead({ title: 'Page not found' });
</script>

<template>
    <main>
        <h1>Page not found</h1>
        <p>Nothing is at this address.</p>
        <a href="/">Go to the start page</a>
    </main>
</template>
