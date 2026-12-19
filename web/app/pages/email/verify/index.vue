<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { StatusPage } from '~/types/api';

/**
 * For someone who is signed in before verifying their address. With this
 * app's registration nobody is (a new user can only sign in once they've
 * followed the emailed link), so this page is only reached with the
 * keyring.registration.reveal_taken option on.
 */
useHead({ title: 'Email verification' });

const session = await useSession();
const { props } = await loadKeyringPage<StatusPage>();

const status = ref(await takeStatus());
const form = useForm({}, { navigate: go });

async function resend() {
    const answer = await form.post('/api/email/verification-notification');

    if (answer.ok) {
        status.value = answer.data.message ?? null;
    }
}
</script>

<template>
    <AuthLayout
        v-if="props"
        :tenant="session.name"
        title="Email verification"
        description="Please verify your email address by clicking on the link we just emailed to you."
    >
        <StatusMessage v-if="status" class="mb-6">{{ status }}</StatusMessage>

        <form class="space-y-6 text-center" @submit.prevent="resend">
            <UButton
                type="submit"
                color="neutral"
                variant="outline"
                size="lg"
                block
                :disabled="form.processing"
            >
                <Spinner v-if="form.processing" />
                Resend verification email
            </UButton>

            <InputError v-if="form.error" :message="form.error" />

            <SignOutLink>Sign out</SignOutLink>
        </form>
    </AuthLayout>
</template>
