<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { EmailChangePage } from '~/types/api';

/**
 * Emailed links open this page. Nothing changes until the button is
 * pressed, so mail scanners that open links can't confirm or revert
 * anything. The link carries its token in the URL, and the button posts it
 * in the body, so the request that acts doesn't put it in a URL a second
 * time.
 */
definePageMeta({ emailedLink: true });

const session = await useSession();
const page = await loadKeyringPage<EmailChangePage>();
const confirming = useRoute().params.action === 'confirm';

useHead({ title: confirming ? 'Confirm email change' : 'Undo email change' });

const form = useForm({}, { navigate: go });

function answer(props: EmailChangePage) {
    void form.post(props.url, { transform: () => ({ token: props.token }) });
}
</script>

<template>
    <LinkGone v-if="page.linkGone" :tenant="session.name" />
    <AuthLayout
        v-else
        :tenant="session.name"
        title="Email address change"
        description="Someone asked to change the email address on your account."
    >
        <form
            v-if="page.props"
            class="grid gap-6 text-center"
            @submit.prevent="answer(page.props)"
        >
            <p class="text-sm text-muted-ink">
                {{
                    confirming
                        ? 'Press the button to confirm this email address change.'
                        : 'Didn’t ask for this? Undo it to put your old address back. Every session will be signed out, and sign-in methods added shortly before the change or since will be removed.'
                }}
            </p>

            <UButton
                type="submit"
                :color="confirming ? 'primary' : 'neutral'"
                :variant="confirming ? 'solid' : 'outline'"
                size="lg"
                block
                :disabled="form.processing"
            >
                <Spinner v-if="form.processing" />
                {{
                    confirming
                        ? 'Confirm the change'
                        : 'This wasn’t me, undo it'
                }}
            </UButton>

            <InputError v-if="form.error" :message="form.error" />
        </form>
        <InputError v-else-if="page.refused" :message="page.refused" />
    </AuthLayout>
</template>
