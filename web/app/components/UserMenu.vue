<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import type { SignedInUser } from '~/types/api';

/**
 * The signed-in person's menu (who they are, settings, the admin console
 * for someone who may take an admin role, log out) behind their initials
 * and name; on a phone the name is left to screen readers. The console's
 * link is /admin, which sends them on to activate a role when they must.
 */
const { user } = defineProps<{ user: SignedInUser }>();

// An item that leaves the page leaves focus to the next one. The menu gives
// focus back to its button only once it has gone, which can be after that page
// has drawn, so it doesn't then; an item for the page that's open goes nowhere.
const settings = '/settings/profile';
const router = useRouter();
let leaving = false;

function leave() {
    leaving = true;
}

function leaveFor(path: string) {
    if (router.currentRoute.value.path !== path) {
        leave();
    }
}

function focusButtonUnlessLeaving(event: Event) {
    if (leaving) {
        event.preventDefault();
    }

    leaving = false;
}

const items = computed<DropdownMenuItem[][]>(() => [
    [
        {
            type: 'label',
            label: user.name,
            description: user.email,
            avatar: { text: initials(user.name) },
        },
    ],
    [
        {
            label: 'Settings',
            icon: 'i-lucide-settings',
            to: settings,
            onSelect: () => leaveFor(settings),
        },
        ...(user.adminConsole
            ? [
                  {
                      label: 'Admin console',
                      icon: 'i-lucide-user-cog',
                      to: '/admin',
                      onSelect: () => leaveFor('/admin'),
                  },
              ]
            : []),
    ],
    [
        {
            label: 'Log out',
            icon: 'i-lucide-log-out',
            onSelect: () => {
                leave();
                void signOut();
            },
        },
    ],
]);
</script>

<template>
    <UDropdownMenu
        :items="items"
        :content="{ align: 'end', onCloseAutoFocus: focusButtonUnlessLeaving }"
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
