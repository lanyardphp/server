<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { EmailVerificationPage } from '~/types/api';

/**
 * The link in a verification email opens this page for someone who is
 * signed in. Opening it verifies nothing: the button does, by posting the
 * link's signature in the body, so a mail scanner that fetches the link
 * changes nothing.
 *
 * With this app's registration a new user never sees it. They open the
 * link signed out, are sent to sign in, and signing in from that browser is
 * what verifies their address. It's here for the
 * keyring.registration.reveal_taken option, which signs new users in
 * before they've verified.
 */
definePageMeta({ emailedLink: true });
useHead({ title: 'Verify your email address' });

const session = await useSession();
const page = await loadKeyringPage<EmailVerificationPage>();

const form = useForm({}, { navigate: go });

function verify(props: EmailVerificationPage) {
    void form.post(props.url, {
        transform: () => ({
            expires: props.expires,
            signature: props.signature,
        }),
    });
}
</script>

<template>
    <LinkGone v-if="page.linkGone" :tenant="session.name" />
    <AuthLayout
        v-else
        :tenant="session.name"
        title="Verify your email address"
        description="One more step to finish setting up your account."
    >
        <form
            v-if="page.props"
            class="grid gap-6 text-center"
            @submit.prevent="verify(page.props)"
        >
            <p class="text-sm text-muted-ink">
                Press the button to confirm that
                <span class="font-medium text-ink">{{ page.props.email }}</span>
                is your email address.
            </p>

            <UButton type="submit" size="lg" block :disabled="form.processing">
                <Spinner v-if="form.processing" />
                Verify email address
            </UButton>

            <InputError v-if="form.error" :message="form.error" />

            <SignOutLink>Not you? Sign out</SignOutLink>
        </form>
        <InputError v-else-if="page.refused" :message="page.refused" />
    </AuthLayout>
</template>
