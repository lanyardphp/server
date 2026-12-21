<script setup lang="ts">
/**
 * Settings, inside a person's pages: its heading and a tab for each
 * section above the open one. The section's page names itself in an h1.
 */
const sections = [
    { title: 'Profile', to: '/settings/profile' },
    { title: 'Security', to: '/settings/security' },
    { title: 'Appearance', to: '/settings/appearance' },
];

const route = useRoute();
</script>

<template>
    <div class="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <header class="mb-6 space-y-1">
            <h2 class="text-xl font-medium tracking-tight">Settings</h2>
            <p class="text-sm text-muted-ink">
                Manage your profile and account settings
            </p>
        </header>

        <LinkTabs aria-label="Settings" class="mb-6">
            <LinkTab
                v-for="section in sections"
                :key="section.title"
                :to="section.to"
                :current="route.path.startsWith(section.to)"
            >
                {{ section.title }}
            </LinkTab>
        </LinkTabs>

        <section class="space-y-6">
            <slot />
        </section>
    </div>
</template>
