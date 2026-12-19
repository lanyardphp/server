<script setup lang="ts">
import type { ErrorInteraction } from '~/types/api';

useHead({ title: 'Something went wrong' });

const session = await useSession();
const page = await loadInteraction<ErrorInteraction>('error');
const reason = page?.reason ?? INTERACTION_EXPIRED;
</script>

<template>
    <InteractionError :tenant="session.name" :reason="reason" />
</template>
