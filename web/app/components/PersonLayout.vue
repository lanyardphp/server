<script setup lang="ts">
import type { SignedInUser } from '~/types/api';

/**
 * A person's own pages: whose sign-in this is, their pages (the open one
 * underlined in Signal Blue), the theme switch and their menu, above the
 * page. On a phone the links take a row of their own. The name and the
 * menu wait for the session; the page stays where it is meanwhile.
 */
const { tenant, user } = defineProps<{
    tenant: string;
    user: SignedInUser | null;
}>();

// Security's data is never prefetched: the page may ask for a fresh
// sign-in, which a passing pointer mustn't start.
const pages = [
    { title: 'Your apps', to: '/dashboard', prefetch: true },
    { title: 'Security', to: '/settings/security', prefetch: false },
    { title: 'Agents', to: '/agents', prefetch: true },
];

const route = useRoute();
</script>

<template>
    <div class="flex min-h-svh w-full flex-col">
        <header
            class="flex flex-wrap items-center gap-x-7 border-b border-hairline px-4 sm:px-6"
        >
            <div class="flex h-16 items-center">
                <TenantMark v-if="tenant" :name="tenant" />
            </div>
            <nav
                aria-label="Account"
                class="order-last flex w-full flex-wrap gap-x-6 md:order-none md:w-auto"
            >
                <ULink
                    v-for="page in pages"
                    :key="page.title"
                    raw
                    :to="page.to"
                    v-bind="page.prefetch ? prefetchOnHover(page.to) : {}"
                    :active="route.path === page.to"
                    :aria-current="route.path === page.to ? 'page' : undefined"
                    class="-mb-px inline-flex h-12 items-center border-b-2 border-transparent text-[15px] font-medium text-soft transition-colors duration-150 hover:text-ink aria-[current=page]:border-signal aria-[current=page]:text-ink md:h-16"
                >
                    {{ page.title }}
                </ULink>
            </nav>
            <div class="ml-auto flex h-16 items-center gap-3">
                <ThemeSwitch />
                <UserMenu v-if="user" :user="user" />
            </div>
        </header>
        <main class="flex flex-1 flex-col">
            <slot />
        </main>
    </div>
</template>
