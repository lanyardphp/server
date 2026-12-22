<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import type { SignedInUser } from '~/types/api';

/**
 * The signed-in person's menu (who they are, settings, log out) behind
 * their initials and name; on a phone the name is left to screen readers.
 */
const { user } = defineProps<{ user: SignedInUser }>();

// An item that leaves the page leaves focus to the next one. The menu gives
// focus back to its button only once it has gone, which can be after that page
// has drawn, so it doesn't then; Settings on Settings goes nowhere.
const settings = '/settings/profile';
const router = useRouter();
let leaving = false;

function leave() {
    leaving = true;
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
            onSelect: () => {
                if (router.currentRoute.value.path !== settings) {
                    leave();
                }
            },
        },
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
