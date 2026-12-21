<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { StatusPage } from '~/types/api';

useHead({ title: 'Forgot password' });

const session = await useSession();
const { props } = await loadKeyringPage<StatusPage>({ forGuests: true });

const status = ref(await takeStatus());
const form = useForm({ email: '' }, { navigate: go });

async function send() {
    const answer = await form.post('/api/forgot-password');

    if (answer.ok) {
        status.value = answer.data.message ?? null;
    }
}
</script>

<template>
    <AuthLayout
        v-if="props"
        :tenant="session.name"
        title="Forgot password"
        description="Enter your email to receive a password reset link"
    >
        <StatusMessage v-if="status" class="mb-6">{{ status }}</StatusMessage>

        <form class="flex flex-col gap-5" @submit.prevent="send">
            <Field label="Work email" :error="form.errors.email">
                <UInput
                    id="email"
                    v-model="form.email"
                    type="email"
                    name="email"
                    size="lg"
                    class="w-full"
                    autocomplete="off"
                    autofocus
                />
            </Field>

            <UButton type="submit" size="lg" block :disabled="form.processing">
                <Spinner v-if="form.processing" />
                Email password reset link
            </UButton>

            <InputError v-if="form.error" :message="form.error" />
        </form>

        <p
            class="mt-6 space-x-1 border-t border-hairline pt-5 text-center text-[13px] text-muted-ink"
        >
            <span>Or, return to</span>
            <TextLink to="/login">sign in</TextLink>
        </p>
    </AuthLayout>
</template>
