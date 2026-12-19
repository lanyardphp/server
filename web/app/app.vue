<script setup lang="ts">
import type { Session } from '~/types/api';

// "Sign in - Lanyard": the page's own title, then the tenant's name.
const session = useState<Session | null>('session');

// Every page follows the system's theme as it changes while the choice is
// the system's, with a theme switch on it or not.
useAppearance();
useHead({
    titleTemplate: (title) =>
        [title, session.value?.name].filter(Boolean).join(' - '),
});
</script>

<template>
    <UApp :toaster="{ position: 'bottom-right', progress: false }">
        <NuxtLayout>
            <NuxtPage />
        </NuxtLayout>
        <!--
            An open dialog marks the rest of the page aria-hidden, sparing
            live regions and their ancestors. With this one in it, the app's
            root is spared and only what it held then is hidden, so the
            toaster's announcer, which renders into the root when a toast
            comes, is heard for a toast the dialog raises.
        -->
        <div aria-live="polite" />
    </UApp>
</template>
