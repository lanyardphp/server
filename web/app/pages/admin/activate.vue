<script setup lang="ts">
import type { AdminContext } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Activate an admin role' });

/**
 * Where the console sends someone who may take an admin role but has none
 * active: the roles they may take, from the console's frame.
 */
const { data: page, refused } = await useConsolePage();
const context = useState<AdminContext | null>('admin-context');
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Activate an admin role">
            None of your admin roles is active. The console opens while one is.
        </ConsoleHeading>
        <AdminRoleList :roles="context?.adminRoles ?? []" />
    </template>
</template>
