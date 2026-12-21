<script setup lang="ts">
import type { Purpose } from '@entity/keyring/vue-headless';
import type { ChallengePage } from '~/types/api';

/**
 * Keyring's second step of signing in (purpose "login") and its step-up
 * confirmation (purpose "confirm"), with the app the authorize request
 * behind either is for. The props come from the page's own path under
 * /api, so a link to one factor (/login/challenge/totp) shows that one.
 */
const { purpose } = defineProps<{ purpose: Purpose }>();

const session = await useSession();
const page = await loadKeyringPage<ChallengePage>();
</script>

<template>
    <AuthLayout :tenant="session.name">
        <ChallengeForm
            v-if="page.props"
            :purpose="purpose"
            :page="page.props"
        />
        <InputError v-else-if="page.refused" :message="page.refused" />
    </AuthLayout>
</template>
