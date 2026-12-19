<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ProfilePage } from '~/types/api';

useHead({ title: 'Profile settings' });

const session = await useSession();
const { data: page, reload } = await usePageData<ProfilePage>();
const status = ref(page.value === null ? null : await takeStatus());

const { tell } = useChanges();
const profile = useForm({ name: session.user?.name ?? '' }, { navigate: go });
const newEmail = useForm({ email: '' }, { navigate: go });
const cancelling = ref(false);
const cancelRefused = ref<string | null>(null);

async function saveName() {
    const answer = await profile.patch('/api/settings/profile');

    if (answer.ok && session.user !== null) {
        session.user.name = profile.name;
        tell(answer);
    }
}

/**
 * Keyring protects the address: the new one confirms from an emailed
 * link, and the current one may have to as well (or undo it).
 */
async function changeEmail() {
    const answer = await newEmail.post('/api/user/email');

    if (answer.ok) {
        newEmail.reset();
        status.value = answer.data.message ?? null;
        await reload();
    }
}

/** Cancelling may need a recent check first (a 423), or be refused where nothing can confirm one. */
async function cancelChange() {
    cancelling.value = true;
    const answer = await call('DELETE', '/api/user/email');
    cancelling.value = false;
    cancelRefused.value =
        answer.ok || answer.to !== null ? null : answer.message;

    if (answer.ok) {
        status.value = answer.data.message ?? null;
        await reload();
    }
}

async function resendVerification() {
    const answer = await call('POST', '/api/email/verification-notification');

    if (answer.ok) {
        status.value = answer.data.message ?? null;
    }
}
</script>

<template>
    <PersonLayout
        v-if="page && session.user"
        :tenant="session.name"
        :user="session.user"
    >
        <SettingsLayout>
            <h1 class="sr-only">Profile settings</h1>

            <InsetCard aria-labelledby="profile">
                <InsetCardHeader>
                    <div>
                        <InsetCardTitle id="profile">Profile</InsetCardTitle>
                        <InsetCardDescription
                            >Update your name</InsetCardDescription
                        >
                    </div>
                </InsetCardHeader>

                <form
                    class="space-y-4 rounded-card border border-line bg-paper p-4"
                    @submit.prevent="saveName"
                >
                    <Field label="Name" :error="profile.errors.name">
                        <UInput
                            v-model="profile.name"
                            name="name"
                            required
                            autocomplete="name"
                            placeholder="Full name"
                            class="block w-full sm:max-w-sm"
                        />
                    </Field>

                    <UButton
                        type="submit"
                        :disabled="profile.processing"
                        data-test="update-profile-button"
                    >
                        Save
                    </UButton>
                </form>
            </InsetCard>

            <InsetCard aria-labelledby="email-address">
                <InsetCardHeader>
                    <div>
                        <InsetCardTitle id="email-address"
                            >Email address</InsetCardTitle
                        >
                        <InsetCardDescription>
                            Keyring protects your email: a change has to be
                            confirmed from the new address, and the old one can
                            undo it.
                        </InsetCardDescription>
                    </div>
                </InsetCardHeader>

                <InsetCardBody class="space-y-4 p-4">
                    <p class="text-sm">
                        Currently
                        <span class="font-medium">{{
                            session.user.email
                        }}</span>
                    </p>

                    <p
                        v-if="
                            page.mustVerifyEmail && !session.user.emailVerified
                        "
                        class="text-sm text-muted-ink"
                    >
                        Your email address is unverified.
                        <button
                            type="button"
                            class="cursor-pointer text-ink underline underline-offset-4"
                            @click="resendVerification"
                        >
                            Re-send the verification email.
                        </button>
                    </p>

                    <div
                        v-if="page.pendingEmail"
                        class="space-y-3 rounded-lg border border-hairline bg-ground-2 p-4 text-sm"
                    >
                        <p>
                            Changing to
                            <span class="font-medium">{{
                                page.pendingEmail.email
                            }}</span
                            >.
                            {{
                                page.pendingEmail.confirmed
                                    ? 'The new address is confirmed.'
                                    : 'Waiting for the new address to confirm.'
                            }}
                            <template
                                v-if="
                                    page.pendingEmail.needsCurrentConfirmation
                                "
                            >
                                Your current address needs to confirm too.
                            </template>
                        </p>
                        <UButton
                            color="neutral"
                            variant="outline"
                            size="sm"
                            :disabled="cancelling"
                            @click="cancelChange"
                        >
                            Cancel the change
                        </UButton>
                        <InputError
                            v-if="cancelRefused"
                            :message="cancelRefused"
                        />
                    </div>

                    <form
                        v-else
                        class="space-y-4"
                        @submit.prevent="changeEmail"
                    >
                        <Field
                            label="New email address"
                            :error="newEmail.errors.email"
                        >
                            <UInput
                                v-model="newEmail.email"
                                type="email"
                                name="email"
                                required
                                autocomplete="email"
                                placeholder="new@example.com"
                                class="sm:max-w-sm"
                            />
                        </Field>

                        <UButton type="submit" :disabled="newEmail.processing">
                            Send confirmation
                        </UButton>
                    </form>

                    <StatusMessage v-if="status">{{ status }}</StatusMessage>
                </InsetCardBody>
            </InsetCard>

            <DeleteAccount />
        </SettingsLayout>
    </PersonLayout>
</template>
