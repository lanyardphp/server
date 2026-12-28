<script setup lang="ts">
import { routes, useForm, usePasskeyLogin } from '@entity/keyring/vue-headless';
import type { LoginPage } from '~/types/api';

useHead({ title: 'Sign in' });

const session = await useSession();
const { props } = await loadKeyringPage<LoginPage>({ forGuests: true });
const status = await takeStatus();

const form = useForm(
    { email: props?.email ?? '', password: '', remember: false },
    { navigate: go },
);
form.setError(takeFlashedErrors());

// Email first: Continue only shows the password field on the same form, so
// nothing is sent (and no account looked up) before the person signs in. A
// login_hint, or a sign in that came back refused, starts there.
const askingPassword = ref(form.email !== '' || form.hasErrors);

// Passkeys show up in the email field's autofill, or behind the button.
const passkey = reactive(
    usePasskeyLogin({
        autofill: true,
        remember: () => form.remember,
        navigate: go,
    }),
);

const mayRegister = computed(
    () =>
        props !== null &&
        (props.registration.open ||
            props.registration.invited ||
            props.registration.domains.length > 0),
);

function submit() {
    if (!askingPassword.value) {
        askingPassword.value = true;

        return;
    }

    void form.post(routes.login);
}
</script>

<template>
    <AuthLayout v-if="props" :tenant="session.name" ridge>
        <div class="mb-6 flex flex-col items-center gap-3 text-center">
            <NoSessionYet />
            <h1 class="text-[28px] leading-tight font-medium">Sign in</h1>
            <p v-if="props.app" class="text-[15px] text-muted-ink">
                to continue to
                <b class="font-semibold text-ink">{{ props.app }}</b>
            </p>
        </div>

        <StatusMessage v-if="status" class="mb-6">{{ status }}</StatusMessage>

        <form class="flex flex-col gap-5" @submit.prevent="submit">
            <div class="grid gap-3.5">
                <Field label="Work email" :error="form.errors.email">
                    <UInput
                        id="email"
                        v-model="form.email"
                        type="email"
                        name="email"
                        size="lg"
                        class="w-full"
                        required
                        :autofocus="!askingPassword"
                        autocomplete="username webauthn"
                    />
                </Field>

                <Field
                    v-if="askingPassword"
                    label="Password"
                    :error="form.errors.password"
                >
                    <template v-if="props.canResetPassword" #hint>
                        <TextLink to="/forgot-password" class="text-[13px]">
                            Forgot your password?
                        </TextLink>
                    </template>
                    <PasswordInput
                        id="password"
                        v-model="form.password"
                        name="password"
                        size="lg"
                        class="w-full"
                        required
                        autofocus
                        autocomplete="current-password"
                    />
                </Field>

                <!-- On the first step too: a passkey signs in from there. -->
                <UCheckbox
                    v-model="form.remember"
                    name="remember"
                    label="Remember me"
                />

                <UButton
                    type="submit"
                    size="lg"
                    block
                    :disabled="form.processing"
                >
                    <Spinner v-if="form.processing" />
                    {{ askingPassword ? 'Sign in' : 'Continue' }}
                </UButton>

                <InputError v-if="form.error" :message="form.error" />
            </div>

            <div v-if="passkey.supported" class="grid gap-4">
                <TextDivider>or</TextDivider>
                <UButton
                    type="button"
                    color="neutral"
                    variant="outline"
                    size="lg"
                    block
                    :disabled="passkey.processing"
                    @click="passkey.signIn"
                >
                    <Spinner v-if="passkey.processing" />
                    <UIcon
                        v-else
                        name="i-lucide-key-round"
                        class="size-4"
                        aria-hidden="true"
                    />
                    Sign in with a passkey
                </UButton>
                <InputError v-if="passkey.error" :message="passkey.error" />
            </div>

            <p
                v-if="props.canRegister"
                class="text-center text-[13px] text-muted-ink"
            >
                No account yet?
                <TextLink v-if="mayRegister" to="/register">Sign up</TextLink>
                <template v-else>Ask your admin for an invite.</template>
            </p>
        </form>

        <p
            v-if="session.demo"
            class="mt-6 border-t border-hairline pt-5 text-center text-[13px] text-muted-ink"
        >
            Trying the demo? The accounts are on the
            <TextLink to="/">home page</TextLink>.
        </p>

        <DemoLocationPicker
            v-if="session.demoLocation"
            :location="session.demoLocation"
        />
    </AuthLayout>
</template>
