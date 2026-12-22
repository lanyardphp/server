<script setup lang="ts">
import type { LogoutInteraction } from '~/types/api';

const session = await useSession();
const page = ref(await loadInteraction<LogoutInteraction>('logout'));
const signingOut = ref(false);

useHead({ title: () => (page.value ? 'Sign out' : 'Something went wrong') });

async function signOut() {
    signingOut.value = true;

    if (!(await decide('logout')).ok) {
        page.value = null;
    }
}
</script>

<template>
    <InteractionLayout v-if="page" :tenant="session.name" title="Sign out?">
        <template #lead>
            <p>
                <template v-if="page.client">
                    {{ page.client.name }} asked to sign you out of
                    {{ session.name }}.
                </template>
                This signs you out of every app you signed in to with this
                account.
            </p>
        </template>

        <div class="grid gap-2">
            <UButton size="lg" block :disabled="signingOut" @click="signOut">
                <Spinner v-if="signingOut" />
                Sign out
            </UButton>
            <ActionLink to="/">Stay signed in</ActionLink>
        </div>
    </InteractionLayout>

    <InteractionError
        v-else
        :tenant="session.name"
        :reason="INTERACTION_EXPIRED"
        :take-focus="signingOut"
    />
</template>
