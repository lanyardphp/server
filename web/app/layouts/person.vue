<script setup lang="ts">
import type { Session } from '~/types/api';

/**
 * A person's own pages (definePageMeta({ layout: 'person' })) in their
 * header, which stays as one page follows another: what's focused in it,
 * such as the theme switch, stays focused. It's drawn at once, around the
 * page, and fills in when the session says who is signed in (the page asks
 * first): drawn only then, it would mount the page a second time.
 */
const session = useState<Session | null>('session');
</script>

<template>
    <PersonLayout :tenant="session?.name ?? ''" :user="session?.user ?? null">
        <slot />
    </PersonLayout>
</template>
