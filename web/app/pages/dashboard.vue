<script setup lang="ts">
import type { DashboardPage } from '~/types/api';

useHead({ title: 'Your apps' });

// /api/session first: after a full load it's the request that reads a
// status flashed for this page.
const session = await useSession();
const { data: page, reload } = await usePageData<DashboardPage>();
const status = page.value === null ? null : await takeStatus();
const alerts = takeSignInAlerts();

const firstName = computed(() => session.user?.name.split(' ')[0] ?? '');
const lastSignIns = computed(
    () =>
        new Map(
            page.value?.connectedApps.map((app) => [
                app.clientId,
                app.lastSignedInAt,
            ]),
        ),
);

// A refused request keeps the panel, to say why, even with nothing left to
// ask for.
const asking = ref<string | null>(null);
const refused = ref(false);
const showsAsking = computed(
    () => (page.value?.yourApps.requestable.length ?? 0) > 0 || refused.value,
);

async function askFor(clientId: string) {
    asking.value = clientId;
    const answer = await call('POST', '/api/access-requests', {
        client_id: clientId,
    });
    asking.value = null;
    refused.value = !answer.ok && answer.to === null;
    await reload();
}

/** "Good morning", by the viewer's clock. */
function greeting(): string {
    const hour = new Date().getHours();

    if (hour < 12) {
        return 'Good morning';
    }

    return hour < 18 ? 'Good afternoon' : 'Good evening';
}
</script>

<template>
    <PersonLayout
        v-if="page && session.user"
        :tenant="session.name"
        :user="session.user"
    >
        <div
            class="mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-7 px-4 pt-8 pb-14 sm:px-6"
        >
            <SignInAlerts v-if="alerts.length > 0" :alerts="alerts" />

            <UAlert
                v-if="session.replaceRecoveryCodes"
                role="alert"
                icon="i-lucide-triangle-alert"
                title="Make new recovery codes"
            >
                <template #description>
                    One of your recovery codes has been used.
                    <ULink raw to="/settings/security" class="underline">
                        Make a new set
                    </ULink>
                    and save it, so you still have a way back in.
                </template>
            </UAlert>

            <StatusMessage v-if="status">{{ status }}</StatusMessage>

            <section
                aria-label="Your session"
                class="flex flex-wrap items-center gap-x-6 gap-y-5 rounded-panel border border-line bg-paper px-6 py-5"
            >
                <SignedIn class="flex-none" />
                <div class="flex flex-[1_1_320px] flex-col gap-1">
                    <h1 class="text-[30px] leading-[1.1] font-medium">
                        {{ greeting() }}, {{ firstName }}
                    </h1>
                    <p class="text-[15px] text-muted-ink">
                        Signed in<template v-if="page.session.signedInAt">
                            at
                            <time
                                :datetime="page.session.signedInAt"
                                :title="fullDate(page.session.signedInAt)"
                                class="font-mono text-[13.5px]"
                                >{{ timeOrDate(page.session.signedInAt) }}</time
                            ></template
                        ><template v-if="page.session.factors.length > 0">
                            with your
                            {{ factorList(page.session.factors) }}</template
                        >
                        <UBadge
                            v-bind="assuranceTag(page.session.assurance)"
                            class="ml-1 align-[1px]"
                        >
                            {{ assuranceLabels[page.session.assurance] }}
                        </UBadge>
                    </p>
                </div>
            </section>

            <section
                v-if="page.yourApps.open.length > 0"
                aria-labelledby="your-apps"
                class="flex flex-col gap-3.5"
            >
                <h2 id="your-apps" class="text-[22px] font-medium">
                    Your apps
                </h2>
                <ul
                    class="grid grid-cols-[repeat(auto-fill,minmax(min(230px,100%),1fr))] gap-4"
                >
                    <li
                        v-for="app in page.yourApps.open"
                        :key="app.clientId"
                        class="grid"
                    >
                        <AppLetter
                            :app="app"
                            :last-signed-in-at="lastSignIns.get(app.clientId)"
                        />
                    </li>
                </ul>
            </section>

            <div
                v-if="showsAsking || page.connectedApps.length > 0"
                class="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-5"
            >
                <InsetCard v-if="showsAsking" aria-labelledby="ask-for-access">
                    <InsetCardHeader>
                        <div>
                            <InsetCardTitle
                                id="ask-for-access"
                                class="text-[19px]"
                            >
                                Ask for access
                            </InsetCardTitle>
                            <InsetCardDescription>
                                Apps you can’t use yet. An admin decides, and
                                this list shows what they said.
                            </InsetCardDescription>
                        </div>
                    </InsetCardHeader>
                    <InsetCardList v-if="page.yourApps.requestable.length > 0">
                        <li
                            v-for="app in page.yourApps.requestable"
                            :key="app.clientId"
                            class="flex items-center justify-between gap-3 px-3.5 py-3 text-[13.5px]"
                        >
                            <span class="flex flex-col gap-0.5">
                                <span class="font-semibold text-ink">{{
                                    app.name
                                }}</span>
                                <span
                                    v-if="app.requestState === 'pending'"
                                    class="text-[12.5px] text-muted-ink"
                                >
                                    You asked. An admin will look at it.
                                </span>
                                <span
                                    v-else-if="app.requestState === 'denied'"
                                    class="text-[12.5px] text-muted-ink"
                                >
                                    Not approved last time
                                </span>
                            </span>
                            <UBadge
                                v-if="app.requestState === 'pending'"
                                color="neutral"
                                variant="outline"
                            >
                                Request pending
                            </UBadge>
                            <UButton
                                v-else
                                color="neutral"
                                variant="outline"
                                size="lg"
                                :disabled="asking !== null"
                                :aria-label="`Ask for access to ${app.name}`"
                                @click="askFor(app.clientId)"
                            >
                                Ask for access
                            </UButton>
                        </li>
                    </InsetCardList>
                    <!-- The refusal is the API’s, worded for operators; the
                    list already shows where the app stands now. -->
                    <InputError
                        v-if="refused"
                        class="px-3 pb-2"
                        message="You can’t ask for that app now. The list above shows what you can open and ask for."
                    />
                </InsetCard>

                <InsetCard
                    v-if="page.connectedApps.length > 0"
                    aria-labelledby="connected-apps"
                >
                    <InsetCardHeader>
                        <div>
                            <InsetCardTitle
                                id="connected-apps"
                                class="text-[19px]"
                            >
                                Connected apps
                            </InsetCardTitle>
                            <InsetCardDescription>
                                Apps you signed in to with this account. Each
                                knows you by a different ID.
                            </InsetCardDescription>
                        </div>
                    </InsetCardHeader>
                    <InsetCardList>
                        <li
                            v-for="app in page.connectedApps"
                            :key="app.clientId"
                            class="flex items-center justify-between gap-3 px-3.5 py-3 text-[13.5px]"
                        >
                            <span class="font-semibold text-ink">{{
                                app.name
                            }}</span>
                            <span
                                class="text-[12.5px] text-muted-ink"
                                :title="fullDate(app.lastSignedInAt)"
                            >
                                last signed in {{ ago(app.lastSignedInAt) }}
                            </span>
                        </li>
                    </InsetCardList>
                </InsetCard>
            </div>

            <ThingsToTry :settings="page.demoSettings" />
        </div>
    </PersonLayout>
</template>
