<script setup lang="ts">
import type { SecurityPage } from '~/types/api';

useHead({ title: 'Security settings' });

const session = await useSession();
const { data: page, reload } = await usePageData<SecurityPage>();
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
</script>

<template>
    <PersonLayout
        v-if="page && session.user"
        :tenant="session.name"
        :user="session.user"
    >
        <SettingsLayout>
            <h1 class="sr-only">Security settings</h1>

            <InsetCard aria-labelledby="security-summary">
                <div class="space-y-1 p-3">
                    <h2 id="security-summary" class="text-base font-medium">
                        Security
                    </h2>
                    <p class="text-[13px] leading-5 text-muted-ink">
                        How you sign in, where you’re signed in and what’s
                        happened on your account lately.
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
                v-if="!page.hasSecondFactor"
                role="alert"
                icon="i-lucide-key-round"
                title="Add a second factor to carry on"
                description="Everyone here signs in with two factors. Add a passkey, a security key or an authenticator app below, and the rest of the app opens up. An emailed code doesn’t count: it’s an extra step, not a second factor."
            />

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
    </PersonLayout>
</template>
