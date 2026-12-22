<script setup lang="ts">
import type { AppsPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Apps' });

const { data: page, refused } = await useConsolePage<AppsPage>();
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <AppsList v-else-if="page" :page="page" />
</template>
