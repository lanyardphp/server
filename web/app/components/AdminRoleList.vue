<script setup lang="ts">
import type { AdminRoleTag } from '~/types/api';

/** The admin roles someone may take, each saying whether it's active and until when. */
const { roles } = defineProps<{ roles: AdminRoleTag[] }>();
</script>

<template>
    <ul
        aria-label="Your admin roles"
        class="flex max-w-xl flex-col divide-y divide-hairline rounded-card border border-line bg-paper"
    >
        <li
            v-for="role in roles"
            :key="roleName(role)"
            class="flex items-center justify-between gap-3 px-4 py-3 text-sm"
        >
            <span class="font-medium">{{ roleName(role) }}</span>
            <UBadge
                v-if="role.activeUntil === null"
                color="neutral"
                variant="outline"
            >
                Not active
            </UBadge>
            <UBadge v-else>Active until {{ until(role.activeUntil) }}</UBadge>
        </li>
    </ul>
</template>
