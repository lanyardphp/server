<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import type { SignedInUser } from '~/types/api';

/**
 * The signed-in person's menu (who they are, settings, log out) behind
 * their initials and name; on a phone the name is left to screen readers.
 */
const { user } = defineProps<{ user: SignedInUser }>();

const items = computed<DropdownMenuItem[][]>(() => [
    [
        {
            type: 'label',
            label: user.name,
            description: user.email,
            avatar: { text: initials(user.name) },
        },
    ],
    [{ label: 'Settings', icon: 'i-lucide-settings', to: '/settings/profile' }],
    [{ label: 'Log out', icon: 'i-lucide-log-out', onSelect: logOut }],
]);

async function logOut() {
    await call('POST', '/api/logout');
    // In full, so nothing the signed-in pages held stays in memory.
    await navigateTo('/', { external: true });
}
</script>

<template>
    <UDropdownMenu
        :items="items"
        :content="{ align: 'end' }"
        :ui="{ content: 'w-56' }"
    >
        <UButton
            color="neutral"
            variant="outline"
            class="gap-2.5 pr-2.5 pl-1 text-sm tracking-normal whitespace-normal max-sm:pr-1"
        >
            <UAvatar :text="initials(user.name)" size="sm" aria-hidden="true" />
            <span class="max-sm:sr-only">{{ user.name }}</span>
        </UButton>
    </UDropdownMenu>
</template>
