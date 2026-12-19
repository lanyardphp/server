<script setup lang="ts">
import type { Session } from '~/types/api';

/**
 * A person's own pages (definePageMeta({ layout: 'person' })) in their
 * header, which stays as one page follows another: what's focused in it,
 * such as the theme switch, stays focused. Drawn once the session says who
 * is signed in, which the page asks for first.
 */
const session = useState<Session | null>('session');
</script>

<template>
    <PersonLayout
        v-if="session?.user"
        :tenant="session.name"
        :user="session.user"
    >
        <slot />
    </PersonLayout>
    <slot v-else />
</template>
