<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ShownSecret } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Add app' });

/**
 * Registering an app: its name, kind and addresses, and whether people are
 * asked to consent. Nobody may use it until an access admin gives access.
 * A confidential app's secret is shown once, on its page, which this one
 * goes to.
 */
const { data: page, refused } = await useConsolePage();
const { tell } = useChanges();

const KINDS = [
    {
        public: false,
        label: 'Confidential',
        hint: 'A server-side app that keeps a secret.',
    },
    {
        public: true,
        label: 'Public, with PKCE',
        hint: 'A phone, desktop or browser app that can’t keep one. Its redirect is an https link the app claims, or http://127.0.0.1 on any port.',
    },
];

const form = useForm(
    {
        name: '',
        public: false,
        redirect_uris: '',
        post_logout_redirect_uris: '',
        backchannel_logout_uri: '',
        third_party: false,
    },
    { navigate: go },
);

async function register() {
    const answer = await form.post('/api/admin/apps');

    if (!answer.ok) {
        return;
    }

    if (typeof answer.data.secret === 'string') {
        showSecretOnce(answer.data as ShownSecret);
    } else {
        tell(answer);
    }

    await navigateTo(appPath(answer.data.id));
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <nav aria-label="Breadcrumb" class="text-[13.5px] text-muted-ink">
            <ULink
                raw
                to="/admin/apps"
                class="text-soft underline underline-offset-3"
                >Apps</ULink
            >
            <span aria-hidden="true"> / </span>Add app
        </nav>
        <ConsoleHeading title="Add app">
            Register an app that signs people in here. Nobody may use it until
            an access admin gives access. Or from the terminal:
            <InlineCode>php artisan lanyard:client</InlineCode>
        </ConsoleHeading>

        <form
            class="flex max-w-[640px] flex-col gap-5 rounded-card border border-line bg-paper px-5 py-5"
            @submit.prevent="register"
        >
            <Field
                label="Name"
                description="As people see it: on their apps page and when they consent."
                :error="form.errors.name"
            >
                <UInput
                    v-model="form.name"
                    name="name"
                    required
                    maxlength="100"
                    class="w-full"
                />
            </Field>

            <fieldset class="grid gap-3">
                <legend class="mb-1 text-[13px] font-medium text-ink/80">
                    Kind
                </legend>
                <label
                    v-for="kind in KINDS"
                    :key="kind.label"
                    class="flex items-start gap-3 text-sm"
                >
                    <input
                        v-model="form.public"
                        type="radio"
                        name="public"
                        :value="kind.public"
                        class="mt-0.5 size-4 accent-ink"
                    />
                    <span class="grid gap-1">
                        <span class="font-medium text-ink">{{
                            kind.label
                        }}</span>
                        <span class="text-[13px] text-muted-ink">{{
                            kind.hint
                        }}</span>
                    </span>
                </label>
                <InputError
                    v-if="form.errors.public ?? form.errors.secret"
                    :message="form.errors.public ?? form.errors.secret"
                />
            </fieldset>

            <Field
                label="Redirect URIs"
                description="Where sign-ins come back to, one a line, matched exactly."
                :error="form.errors.redirect_uris"
            >
                <UTextarea
                    v-model="form.redirect_uris"
                    name="redirect_uris"
                    required
                    :rows="2"
                    class="w-full"
                    :ui="{ base: 'font-mono text-[12.5px] md:text-[12.5px]' }"
                />
            </Field>

            <Field
                label="After logout (optional)"
                description="Where signing out may come back to, one a line."
                :error="form.errors.post_logout_redirect_uris"
            >
                <UTextarea
                    v-model="form.post_logout_redirect_uris"
                    name="post_logout_redirect_uris"
                    :rows="2"
                    class="w-full"
                    :ui="{ base: 'font-mono text-[12.5px] md:text-[12.5px]' }"
                />
            </Field>

            <Field
                label="Back-channel logout URI (optional)"
                description="Where Lanyard tells it that someone signed out."
                :error="form.errors.backchannel_logout_uri"
            >
                <UInput
                    v-model="form.backchannel_logout_uri"
                    name="backchannel_logout_uri"
                    type="url"
                    class="w-full"
                    :ui="{ base: 'font-mono text-[12.5px] md:text-[12.5px]' }"
                />
            </Field>

            <CheckboxField
                v-model="form.third_party"
                name="third_party"
                label="Ask people to consent"
            >
                Each person consents before it gets anything, as for an app
                another organisation runs.
            </CheckboxField>

            <FormError :error="form.error" />

            <UButton
                type="submit"
                :disabled="form.processing"
                class="self-start"
            >
                Register app
            </UButton>
        </form>
    </template>
</template>
