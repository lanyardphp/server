<script setup lang="ts">
import type { AdminRoleTag } from '~/types/api';

/**
 * The admin roles someone may take, each saying whether it's active and
 * until when (a standing one has no end), with whatever the page puts
 * beside each (`end`).
 */
const { roles } = defineProps<{ roles: AdminRoleTag[] }>();

defineSlots<{ end?: (props: { role: AdminRoleTag }) => unknown }>();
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
            <span class="flex items-center gap-3">
                <UBadge v-if="!role.active" color="neutral" variant="outline">
                    Not active
                </UBadge>
                <UBadge v-else-if="role.activeUntil === null">Active</UBadge>
                <UBadge v-else
                    >Active until {{ until(role.activeUntil) }}</UBadge
                >
                <slot name="end" :role="role" />
            </span>
        </li>
    </ul>
</template>
