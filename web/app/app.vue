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
    </UApp>
</template>
