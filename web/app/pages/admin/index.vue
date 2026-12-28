<script setup lang="ts">
import type { AdminContext, OverviewPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Overview' });

/**
 * The console's first page: the admin roles this admin may take, and which
 * are active, from the console's frame; with standing roles, the ones they
 * hold.
 */
const { data: page, refused } = await useConsolePage<OverviewPage>();
const context = useState<AdminContext | null>('admin-context');
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Overview">
            <template v-if="page.standing">
                The admin roles you hold here.
            </template>
            <template v-else>
                The admin roles you may take here, and until when each active
                one lasts.
            </template>
        </ConsoleHeading>
        <AdminRoleList :roles="context?.adminRoles ?? []" />
    </template>
</template>
