<script setup lang="ts">
import type { SecurityPage } from '~/types/api';

definePageMeta({ layout: 'person' });
useHead({ title: 'Security settings' });

// The person layout's header draws from the session.
await useSession();
const {
    data: page,
    reload,
    refused: failed,
} = await usePageData<SecurityPage>();
// Someone who went without a second factor is only sent here to add one by
// what needs it, such as an app that asks for two factors.
const sentToAddOne =
    page.value !== null &&
    !page.value.hasSecondFactor &&
    page.value.secondFactor === 'skipped' &&
    (await pendingStatus()) === 'enroll-first';
// Keyring sends people here from every other page while they have to add
// a second factor or choose a new password (keyring.enrollment_url and
// keyring.password_change_url): the page's notices say why, so that
// status isn't shown again.
const status =
    page.value === null
        ? null
        : await takeStatus({ except: ['enroll-first', 'change-password'] });

if (status !== null) {
    useToast().add({ title: status });
}

const otherSessions = computed(
    () =>
        page.value?.sessions?.filter((session) => !session.current).length ?? 0,
);

/**
 * A method was added. Someone sent here on their way somewhere carries
 * on there: where Keyring says (an authorize request it sent to enroll),
 * or the page of this app they were on, once the account has the second
 * factor that sent them.
 */
async function added(continueTo: string | undefined) {
    await reload();
    const carryOn =
        continueTo ?? (page.value?.hasSecondFactor ? takeCarryOn() : null);

    if (carryOn !== null) {
        await follow(carryOn);
    }
}

/** Who has to have a second factor, where this person is one of them. */
const needsOne: Partial<Record<SecurityPage['secondFactor'], string>> = {
    required: 'Everyone here signs in with two factors.',
    admin: 'Anyone who may take an admin role here signs in with two factors.',
};

/** Why this person has to add a second factor to carry on, or null when they don't. */
const mustAddOne = computed(() => {
    if (!page.value || page.value.hasSecondFactor) {
        return null;
    }

    if (sentToAddOne) {
        return 'Where you were going needs two factors. Add a passkey, a security key or an authenticator app below, and you’ll carry on there.';
    }

    const who = needsOne[page.value.secondFactor];

    return who === undefined
        ? null
        : `${who} Add a passkey, a security key or an authenticator app below, and the rest of the app opens up.`;
});

const heading = useTemplateRef<HTMLHeadingElement>('heading');
const skipping = ref(false);
const { tell } = useChanges();

/**
 * Going on without a second factor, where that's allowed: on to where
 * they were going (an invitation, an authorize request) or the page of
 * this app they were on, as adding one would. Otherwise the page stays,
 * and focus goes to its heading, as the button that had it is gone or was
 * disabled while the skip ran: it says when there was nowhere to go, and
 * a refusal the page as it now is explains (someone just given an admin
 * role needs one) or else says itself. call() may have gone to confirm
 * it's them first.
 */
async function skip() {
    skipping.value = true;
    const answer = await call<{ continue?: string }>(
        'POST',
        '/api/settings/security/skip-second-factor',
    );

    if (!answer.ok && answer.to !== null) {
        return;
    }

    await reload();
    skipping.value = false;
    const carryOn = answer.ok ? (answer.data.continue ?? takeCarryOn()) : null;

    if (carryOn !== null) {
        await follow(carryOn);

        return;
    }

    if (answer.ok) {
        useToast().add({
            title: 'You can add a second factor here whenever you like.',
        });
    } else if (page.value?.secondFactor === 'offered') {
        tell(answer);
    }

    heading.value?.focus();
}
</script>

<template>
    <SettingsLayout v-if="page">
        <h1 ref="heading" tabindex="-1" class="sr-only">Security settings</h1>

        <InsetCard aria-labelledby="security-summary">
            <div class="space-y-1 p-3">
                <h2 id="security-summary" class="text-base font-medium">
                    Security
                </h2>
                <p class="text-[13px] leading-5 text-muted-ink">
                    How you sign in, where you’re signed in and what’s happened
                    on your account lately.
                </p>
            </div>
            <InsetCardBody
                class="flex flex-wrap items-center gap-2 px-4 py-3 text-sm text-muted-ink"
            >
                This session:
                <UBadge v-bind="assuranceTag(page.assurance)">
                    {{ assuranceLabels[page.assurance] }}
                </UBadge>
            </InsetCardBody>
        </InsetCard>

        <UAlert
            v-if="page.mustChangePassword"
            role="alert"
            icon="i-lucide-circle-exclamation-point"
            title="Choose a new password to carry on"
            description="Your password may be known to someone else, so the rest of the app is closed until you change it below, under Password."
        />

        <UAlert
            v-if="mustAddOne"
            role="alert"
            icon="i-lucide-key-round"
            title="Add a second factor to carry on"
            :description="`${mustAddOne} An emailed code doesn’t count: it’s an extra step, not a second factor.`"
        />
        <UAlert
            v-else-if="
                !page.hasSecondFactor &&
                page.secondFactor === 'offered' &&
                !page.mustChangePassword
            "
            role="alert"
            icon="i-lucide-key-round"
            title="Add a second factor?"
            description="With a passkey, a security key or an authenticator app beside your password, someone who learns your password, or gets into your email, still can’t sign in as you. Add one below, or choose Skip for now. You can add one here whenever you like, and an app that needs two factors still asks you for one."
        >
            <template #actions>
                <UButton
                    color="neutral"
                    variant="outline"
                    size="lg"
                    :disabled="skipping"
                    @click="skip"
                >
                    <Spinner v-if="skipping" />
                    Skip for now
                </UButton>
            </template>
        </UAlert>

        <SignInMethods
            :authenticators="page.authenticators"
            :enrollable="page.enrollable"
            :has-second-factor="page.hasSecondFactor"
            :other-sessions="otherSessions"
            :must-change-password="page.mustChangePassword"
            @changed="reload"
            @added="added"
        />

        <WhereSignedIn
            v-if="page.devices && page.sessions"
            :devices="page.devices"
            :sessions="page.sessions"
            @changed="reload"
        />

        <ActivityLog :activity="page.activity" />
    </SettingsLayout>
    <PageFailed v-else-if="failed" />
</template>
