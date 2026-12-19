<script setup lang="ts">
import type { AdminContext, Session } from '~/types/api';

/**
 * The console's pages (definePageMeta({ layout: 'admin' })) in its frame,
 * which stays as one page follows another, so what's focused in it stays
 * focused. It's drawn at once, around the page, and fills in from what the
 * page asked for first (useConsolePage()): the session and the console's
 * nav, roles and break-glass owners.
 */
const session = useState<Session | null>('session');
const context = useState<AdminContext | null>('admin-context');
</script>

<template>
    <AdminLayout
        :nav="context?.adminNav ?? []"
        :roles="context?.adminRoles ?? []"
        :break-glass="context?.breakGlass ?? []"
        :user="session?.user ?? null"
    >
        <slot />
    </AdminLayout>
</template>
