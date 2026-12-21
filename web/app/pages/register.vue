<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { RegisterPage } from '~/types/api';

/**
 * Registering doesn't sign anyone in, and answers the same whether or not
 * the address already has an account: Keyring sends the visitor to the
 * login page with "check your email", and they sign in once they've
 * followed the link it sent. Who may register (config/registration.php):
 * anyone, or only someone with an invitation (which this browser may hold)
 * or an address at one of the domains. The server checks it again when the
 * form is sent.
 */
useHead({ title: 'Register' });

const session = await useSession();
const { props } = await loadKeyringPage<RegisterPage>({ forGuests: true });

const form = useForm(
    { name: '', email: '', password: '', password_confirmation: '' },
    { navigate: go },
);

const takesInvitation = computed(
    () =>
        props !== null &&
        !props.registration.open &&
        !props.registration.invited &&
        props.registration.domains.length === 0,
);

// A refusal keeps what was typed, passwords too; an acceptance leaves the page.
function register() {
    void form.post('/api/register');
}
</script>

<template>
    <AuthLayout
        v-if="props && takesInvitation"
        :tenant="session.name"
        title="Registration is by invitation"
        description="Accounts here are made from an invitation."
    >
        <p class="text-center text-sm text-muted-ink">
            If someone invited you, open the link in your invitation email.
            Already have an account?
            <TextLink to="/login">Sign in</TextLink>
        </p>
    </AuthLayout>

    <AuthLayout
        v-else-if="props"
        :tenant="session.name"
        title="Create an account"
        description="Enter your details below to create your account"
    >
        <StatusMessage v-if="props.registration.invited" class="mb-6">
            You were invited. Register with the address the invitation was sent
            to.
        </StatusMessage>

        <p
            v-if="!props.registration.open && !props.registration.invited"
            class="mb-6 text-sm text-muted-ink"
        >
            Addresses at {{ props.registration.domains.join(', ') }} can
            register here. Anyone else needs an invitation.
        </p>

        <form
            class="flex flex-col gap-5"
            :inert="form.processing"
            @submit.prevent="register"
        >
            <div class="grid gap-3.5">
                <Field label="Name" :error="form.errors.name">
                    <UInput
                        id="name"
                        v-model="form.name"
                        type="text"
                        name="name"
                        size="lg"
                        class="w-full"
                        required
                        autofocus
                        autocomplete="name"
                    />
                </Field>

                <Field label="Work email" :error="form.errors.email">
                    <UInput
                        id="email"
                        v-model="form.email"
                        type="email"
                        name="email"
                        size="lg"
                        class="w-full"
                        required
                        autocomplete="email"
                    />
                </Field>

                <Field
                    label="Password"
                    description="At least 15 characters. A few words you'll remember work well."
                    :error="form.errors.password"
                >
                    <PasswordInput
                        id="password"
                        v-model="form.password"
                        name="password"
                        size="lg"
                        class="w-full"
                        required
                        autocomplete="new-password"
                        passwordrules="minlength: 15;"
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
                        required
                        autocomplete="new-password"
                        passwordrules="minlength: 15;"
                    />
                </Field>

                <UButton type="submit" size="lg" block>
                    <Spinner v-if="form.processing" />
                    Create account
                </UButton>

                <InputError v-if="form.error" :message="form.error" />
            </div>

            <p class="text-center text-[13px] text-muted-ink">
                We'll email you a link to verify your address. You can sign in
                once you've followed it.
            </p>

            <p
                class="border-t border-hairline pt-5 text-center text-[13px] text-muted-ink"
            >
                Already have an account?
                <TextLink to="/login">Sign in</TextLink>
            </p>
        </form>
    </AuthLayout>
</template>
