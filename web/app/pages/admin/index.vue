<script setup lang="ts">
import type { AdminContext } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Overview' });

/**
 * The console's first page: the admin roles this admin may take, and which
 * are active, from the console's frame.
 */
const { data: page, refused } = await useConsolePage();
const context = useState<AdminContext | null>('admin-context');
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Overview">
            The admin roles you may take here, and until when each active one
            lasts.
        </ConsoleHeading>
        <AdminRoleList :roles="context?.adminRoles ?? []" />
    </template>
</template>
