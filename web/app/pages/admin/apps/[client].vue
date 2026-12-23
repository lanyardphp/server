<script setup lang="ts">
import type { AppPage, AppTab } from '~/types/api';

definePageMeta({ layout: 'admin' });

/**
 * One app in the console: its kind, level and signals in the header, then
 * its tabs. Overview shows everything at a glance with "Make a new
 * secret…" and "Retire app…"; Access and Sign-in hold the forms the
 * admin's roles allow, and Access starts a review of the people given it;
 * Logout and signals shows the recent logout tokens; Activity is its audit
 * log. A secret just made is shown here once, in place of all that.
 */
const secret = useShownSecret();
const { data: page, refused, reload } = await useConsolePage<AppPage>();

useHead({ title: () => page.value?.app.name ?? 'App' });

const TABS: { tab: AppTab; label: string }[] = [
    { tab: 'overview', label: 'Overview' },
    { tab: 'access', label: 'Access' },
    { tab: 'sign-in', label: 'Sign-in' },
    { tab: 'signals', label: 'Logout and signals' },
    { tab: 'activity', label: 'Activity' },
];

const shown = computed(() =>
    secret.value !== null && secret.value.id === page.value?.app.id
        ? secret.value
        : null,
);

/** Whether the admin gives access here: to an app that admits only those given it, and not to an agent, which each person allows. */
const mayGiveAccess = computed(
    () =>
        page.value !== null &&
        page.value.can.manageAccess &&
        !page.value.app.everyone &&
        !page.value.app.metadataDocument,
);

/** The sign-in form starts again from what's saved once a save changed it. */
const settingsKey = computed(() => {
    const app = page.value?.app;

    return JSON.stringify([
        app?.minAcr,
        app?.initiateLoginUri,
        app?.refreshTokens,
        app?.firstParty,
    ]);
});

function tabPath(tab: AppTab): string {
    return appPath(page.value!.app.id, tab === 'overview' ? undefined : tab);
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <AppShownSecret
        v-else-if="page && shown"
        :shown="shown"
        @done="secret = null"
    />
    <template v-else-if="page">
        <nav aria-label="Breadcrumb" class="text-[13.5px] text-muted-ink">
            <ULink
                raw
                to="/admin/apps"
                class="text-soft underline underline-offset-3"
                >Apps</ULink
            >
            <span aria-hidden="true"> / </span>{{ page.app.name }}
        </nav>

        <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center gap-3.5">
                <span
                    aria-hidden="true"
                    class="grid size-11 flex-none place-items-center rounded-[9px] border border-hairline bg-ground-2 text-[17px] font-semibold text-ink"
                >
                    {{ page.app.name.charAt(0).toUpperCase() }}
                </span>
                <div class="flex flex-col gap-1">
                    <h1 class="text-[34px] leading-[1.08]">
                        {{ page.app.name }}
                    </h1>
                    <div
                        class="flex flex-wrap items-center gap-2 text-sm text-muted-ink"
                    >
                        {{ page.app.host }}
                        <UBadge color="neutral" variant="outline">{{
                            page.app.kind
                        }}</UBadge>
                        <UBadge
                            v-if="page.app.minimumRaised && !page.app.retired"
                            >{{ page.app.minimumLevel }}</UBadge
                        >
                        <UBadge v-else color="neutral" variant="outline">{{
                            page.app.minimumLevel
                        }}</UBadge>
                        <UBadge v-if="page.app.signals === 'Stream on'">{{
                            page.app.signals
                        }}</UBadge>
                        <UBadge v-else color="neutral" variant="outline">
                            {{
                                page.app.signals ??
                                (page.app.retiredAt
                                    ? `Retired ${when(page.app.retiredAt)}`
                                    : 'Retired')
                            }}
                        </UBadge>
                    </div>
                </div>
            </div>
            <div class="flex flex-wrap gap-2">
                <UButton
                    v-if="page.app.initiateLoginUri && !page.app.retired"
                    color="neutral"
                    variant="outline"
                    :to="page.app.initiateLoginUri"
                    external
                >
                    Open {{ page.app.name }}
                </UButton>
                <UButton
                    v-if="mayGiveAccess && page.tab !== 'access'"
                    :to="tabPath('access')"
                >
                    Give access
                </UButton>
                <ReviewStart
                    v-if="page.canReview && page.tab === 'access'"
                    :of="{ kind: 'app', scopeId: page.app.id }"
                    :name="page.app.name"
                />
            </div>
        </div>

        <p
            v-if="page.app.retired"
            class="rounded-card border border-line bg-paper px-5 py-4 text-sm text-soft"
        >
            {{ page.app.name }} is retired<template v-if="page.app.retiredAt">
                since {{ dateTime(page.app.retiredAt) }}</template
            >: it signs nobody in, and its client ID never signs in again. Its
            history and access records stay.
        </p>

        <LinkTabs :aria-label="`${page.app.name} sections`">
            <LinkTab
                v-for="item in TABS"
                :key="item.tab"
                :to="tabPath(item.tab)"
                :current="page.tab === item.tab"
            >
                {{ item.label }}
            </LinkTab>
        </LinkTabs>

        <div
            v-if="page.tab === 'overview'"
            class="grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] items-start gap-5"
        >
            <div class="flex min-w-0 flex-col gap-5">
                <AppCredentials
                    :app="page.app"
                    :can-rotate="page.can.rotateSecret"
                />
                <AppSignInCard :app="page.app" />
            </div>
            <div class="flex min-w-0 flex-col gap-5">
                <AppWhoHasAccess :page="page" />
                <AppLogoutCard :page="page" />
                <AppRetire
                    v-if="page.can.retire"
                    :app="page.app"
                    @changed="reload"
                />
            </div>
        </div>

        <div
            v-else-if="page.tab === 'access'"
            class="grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] items-start gap-5"
        >
            <AppAccessForm
                v-if="page.can.manageAccess"
                :key="`${page.app.everyone} ${page.app.requestable}`"
                :app="page.app"
                @changed="reload"
            />
            <AppCard v-else title="Who may use it">
                <dl>
                    <AppRow term="Who">{{ page.app.access }}</AppRow>
                    <AppRow term="Asking for access">
                        {{
                            page.app.requestable
                                ? 'Others may ask'
                                : 'Nobody may ask'
                        }}
                    </AppRow>
                </dl>
            </AppCard>
            <div class="flex min-w-0 flex-col gap-5">
                <AppWhoHasAccess :page="page" editable @changed="reload" />
                <AppGiveAccess
                    v-if="mayGiveAccess"
                    :page="page"
                    @changed="reload"
                />
            </div>
        </div>

        <div
            v-else-if="page.tab === 'sign-in'"
            class="grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] items-start gap-5"
        >
            <template v-if="page.can.changeSettings">
                <AppSignInForm
                    :key="settingsKey"
                    :page="page"
                    @changed="reload"
                />
                <AppSignInCard :app="page.app" fixed />
            </template>
            <AppSignInCard v-else :app="page.app" />
        </div>

        <div
            v-else-if="page.tab === 'signals'"
            class="flex max-w-[760px] flex-col gap-3"
        >
            <AppLogoutCard :page="page" />
            <p class="text-[13.5px] text-muted-ink">
                Its stream changes from the terminal:
                <InlineCode>php artisan lanyard:client-settings</InlineCode>
                with <InlineCode>--ssf-push=</InlineCode>,
                <InlineCode>--ssf-poll</InlineCode> or
                <InlineCode>--ssf=none</InlineCode>.
            </p>
        </div>

        <AppActivity v-else :page="page" />
    </template>
</template>
