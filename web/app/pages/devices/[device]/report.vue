<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { DeviceReportPage } from '~/types/api';

/**
 * The "this wasn't me" link from a new sign-in email opens this page.
 * Nothing happens until the button is pressed, so mail scanners that open
 * links can't sign anyone out. The button posts the link's signature in the
 * body, which is the only place Keyring reads it from.
 */
definePageMeta({ emailedLink: true });
useHead({ title: 'Secure your account' });

const session = await useSession();
const page = await loadKeyringPage<DeviceReportPage>();

const form = useForm({}, { navigate: go });

function report(props: DeviceReportPage) {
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
        title="Wasn’t you?"
        description="Someone signed in to your account from a new device."
    >
        <form
            v-if="page.props"
            class="grid gap-6 text-center"
            @submit.prevent="report(page.props)"
        >
            <p class="text-sm text-muted-ink">
                This signs out {{ page.props.device }} and every “remember me”
                sign-in. Change your password afterwards if you think someone
                knows it.
            </p>

            <UButton
                type="submit"
                color="neutral"
                variant="outline"
                size="lg"
                block
                :disabled="form.processing"
            >
                <Spinner v-if="form.processing" />
                Sign that device out
            </UButton>

            <InputError v-if="form.error" :message="form.error" />
        </form>
        <InputError v-else-if="page.refused" :message="page.refused" />
    </AuthLayout>
</template>
