<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ResetPasswordPage } from '~/types/api';

// An emailed link opens this page: its token is in the address.
definePageMeta({ emailedLink: true });
useHead({ title: 'Reset password' });

const session = await useSession();
const { props } = await loadKeyringPage<ResetPasswordPage>({
    forGuests: true,
});

const form = useForm(
    { password: '', password_confirmation: '' },
    { navigate: go },
);

// A refusal keeps what was typed, passwords too; an acceptance leaves the page.
function reset() {
    void form.post('/api/reset-password', {
        transform: (data) => ({
            ...data,
            token: props?.token,
            email: props?.email,
        }),
    });
}
</script>

<template>
    <AuthLayout
        v-if="props"
        :tenant="session.name"
        title="Reset password"
        description="Please enter your new password below"
    >
        <form class="grid gap-3.5" @submit.prevent="reset">
            <Field label="Work email" :error="form.errors.email">
                <UInput
                    id="email"
                    :model-value="props.email"
                    type="email"
                    name="email"
                    size="lg"
                    class="w-full"
                    autocomplete="email"
                    readonly
                />
            </Field>

            <Field label="Password" :error="form.errors.password">
                <PasswordInput
                    id="password"
                    v-model="form.password"
                    name="password"
                    size="lg"
                    class="w-full"
                    autocomplete="new-password"
                    autofocus
                />
            </Field>

            <Field
                label="Confirm password"
                :error="form.errors.password_confirmation"
            >
                <PasswordInput
                    id="password_confirmation"
                    v-model="form.password_confirmation"
                    name="password_confirmation"
                    size="lg"
                    class="w-full"
                    autocomplete="new-password"
                />
            </Field>

            <UButton type="submit" size="lg" block :disabled="form.processing">
                <Spinner v-if="form.processing" />
                Reset password
            </UButton>

            <InputError v-if="form.error" :message="form.error" />
        </form>
    </AuthLayout>
</template>
