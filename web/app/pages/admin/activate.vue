<script setup lang="ts">
import type { AdminRolesPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Activate an admin role' });

/**
 * Where the console sends someone who may take an admin role but has none
 * active: the roles they may take.
 */
const { data: page, refused } = await useConsolePage<AdminRolesPage>();
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Activate an admin role">
            None of your admin roles is active. The console opens while one is.
        </ConsoleHeading>
        <AdminRoleList :roles="page.adminRoles" />
    </template>
</template>
