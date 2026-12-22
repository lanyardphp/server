<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ProfilePage } from '~/types/api';

definePageMeta({ layout: 'person' });
useHead({ title: 'Profile settings' });

const session = await useSession();
const {
    data: page,
    reload,
    refused: failed,
} = await usePageData<ProfilePage>();
const status = ref(page.value === null ? null : await takeStatus());

const { tell } = useChanges();
const profile = useForm({ name: session.user?.name ?? '' }, { navigate: go });
const emailChange = useEmailChange(
    () => page.value?.emailChangeKeys ?? [],
    async (answer) => {
        status.value = answer.data.message ?? null;
        await reload();
    },
);
const { form: newEmail, signers } = emailChange;

/** What a key that can sign the change spares the person, when they have one. */
const keyHint = computed(() => {
    const names = signers.value.map(({ name }) => name);

    return names.length === 0
        ? undefined
        : `Can’t open your current mailbox? Confirm with your ${names.join(' or ')} instead, and only the new address needs to confirm.`;
});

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
 * link, and the current one has to as well (or undo it), unless the
 * button pressed was one of the person's keys, which signs the change.
 */
function changeEmail(event: SubmitEvent) {
    const key =
        event.submitter instanceof HTMLButtonElement
            ? event.submitter.value
            : '';

    return key === ''
        ? emailChange.request()
        : emailChange.requestSignedWith(key);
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

// Where the change stands, after the new address.
const pendingNote = computed(() => {
    const pending = page.value?.pendingEmail;
    const newAddress = pending?.confirmed
        ? 'The new address is confirmed.'
        : 'Waiting for the new address to confirm.';

    return pending?.needsCurrentConfirmation
        ? `${newAddress} Your current address needs to confirm too.`
        : newAddress;
});

async function resendVerification() {
    const answer = await call('POST', '/api/email/verification-notification');

    if (answer.ok) {
        status.value = answer.data.message ?? null;
    }
}
</script>

<template>
    <SettingsLayout v-if="page && session.user">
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

                <FormError :error="profile.error" />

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
                        confirmed from the new address, and the old one can undo
                        it.
                    </InsetCardDescription>
                </div>
            </InsetCardHeader>

            <InsetCardBody class="space-y-4 p-4">
                <p class="text-sm">
                    Currently
                    <span class="font-medium">{{ session.user.email }}</span>
                </p>

                <p
                    v-if="page.mustVerifyEmail && !session.user.emailVerified"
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
                        >. {{ pendingNote }}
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
                        role="alert"
                    />
                </div>

                <form v-else class="space-y-4" @submit.prevent="changeEmail">
                    <Field
                        label="New email address"
                        :description="keyHint"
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

                    <FormError :error="newEmail.error" />

                    <div class="flex flex-wrap items-center gap-2">
                        <UButton type="submit" :disabled="newEmail.processing">
                            Send confirmation
                        </UButton>
                        <UButton
                            v-for="signer in signers"
                            :key="signer.factor"
                            type="submit"
                            :value="signer.factor"
                            color="neutral"
                            variant="outline"
                            :disabled="newEmail.processing"
                            :aria-describedby="
                                newEmail.errors.proof
                                    ? 'email-proof'
                                    : undefined
                            "
                        >
                            Confirm with your {{ signer.name }}
                        </UButton>
                    </div>
                    <InputError
                        v-if="newEmail.errors.proof"
                        id="email-proof"
                        :message="newEmail.errors.proof"
                    />
                </form>

                <StatusMessage v-if="status">{{ status }}</StatusMessage>
            </InsetCardBody>
        </InsetCard>

        <DeleteAccount />
    </SettingsLayout>
    <!-- The data without its user: /api/session failed. -->
    <PageFailed v-else-if="failed || page" />
</template>
