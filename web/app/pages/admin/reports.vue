<script setup lang="ts">
import type { ReportsPage, ReportTab } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Reports' });

/**
 * Three read-only reports as of now, each a tab: who can sign in with a
 * second factor or a passkey, and with which; who hasn't been seen lately,
 * from where "seen" is read and how long each place keeps it; and each
 * app's sign ins. Each bar's blue is the verified or active share, its
 * count and percentage in words beside it.
 */
const { data: page, refused } = await useConsolePage<ReportsPage>();

const TABS: { tab: ReportTab; label: string }[] = [
    { tab: 'mfa', label: 'MFA adoption' },
    { tab: 'inactive', label: 'Inactive accounts' },
    { tab: 'apps', label: 'App usage' },
];

const tabPath = (tab: ReportTab) =>
    tab === 'mfa' ? '/admin/reports' : `/admin/reports?tab=${tab}`;
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Reports">
            How people sign in and what they use, as it stands now.
        </ConsoleHeading>

        <LinkTabs aria-label="Reports sections">
            <LinkTab
                v-for="item in TABS"
                :key="item.tab"
                :to="tabPath(item.tab)"
                :current="page.tab === item.tab"
            >
                {{ item.label }}
            </LinkTab>
        </LinkTabs>

        <template v-if="page.mfa">
            <ConsolePanel title="Everyone who can sign in">
                <ReportBar
                    :count="page.mfa.withSecondFactor"
                    :total="page.mfa.people"
                >
                    With a second factor or passkey
                </ReportBar>
                <p class="max-w-[70ch] text-[13.5px] text-soft">
                    An authenticator app, a passkey or a security key, set up
                    and confirmed. An emailed code isn’t counted: whoever reads
                    the inbox can reset the password too. Offboarded people are
                    left out.
                </p>
            </ConsolePanel>

            <ConsolePanel title="By kind">
                <ReportBar
                    v-for="kind in page.mfa.kinds"
                    :key="kind.factor"
                    :count="kind.people"
                    :total="page.mfa.people"
                >
                    {{ factorTitle(kind.factor) }}
                </ReportBar>
                <p class="text-[13.5px] text-soft">
                    Someone with more than one kind counts in each.
                </p>
            </ConsolePanel>
        </template>

        <template v-else-if="page.inactive">
            <ConsolePanel title="Everyone who can sign in">
                <ReportBar
                    :count="page.inactive.active"
                    :total="page.inactive.people"
                >
                    Seen in the last {{ page.inactive.days }} days
                </ReportBar>
                <p class="max-w-[70ch] text-[13.5px] text-soft">
                    Seen means a sign in at an app, which is kept as long as the
                    account; a request in one of their sessions, which Keyring
                    keeps only until the session ends; or a sign in here, which
                    Keyring’s security log keeps for
                    {{ page.inactive.logDays }} days. Offboarded people are left
                    out.
                </p>
            </ConsolePanel>

            <p
                v-if="page.inactive.accounts.length === 0"
                class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
            >
                Everyone who can sign in was seen in the last
                {{ page.inactive.days }} days.
            </p>
            <template v-else>
                <DataTable label="Inactive accounts">
                    <thead>
                        <tr>
                            <th>Person</th>
                            <th>Joined</th>
                            <th>Last seen</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for="account in page.inactive.accounts"
                            :key="account.id"
                        >
                            <td>
                                <ULink
                                    raw
                                    :to="`/admin/people/${encodeURIComponent(account.id)}`"
                                    class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                                >
                                    {{ account.name }}
                                </ULink>
                                <div class="text-[12.5px] text-muted-ink">
                                    {{ account.email }}
                                </div>
                            </td>
                            <td>
                                {{
                                    account.joinedAt
                                        ? fullDate(account.joinedAt)
                                        : ''
                                }}
                            </td>
                            <td>
                                {{
                                    account.lastSeenAt
                                        ? fullDate(account.lastSeenAt)
                                        : 'Never'
                                }}
                            </td>
                        </tr>
                    </tbody>
                </DataTable>
                <p
                    v-if="
                        page.inactive.accounts.length <
                        page.inactive.people - page.inactive.active
                    "
                    class="text-[13.5px] text-muted-ink"
                >
                    The {{ page.inactive.accounts.length }} unseen longest of
                    {{ page.inactive.people - page.inactive.active }} inactive
                    accounts are listed.
                </p>
            </template>
        </template>

        <template v-else-if="page.apps">
            <p class="max-w-[70ch] text-[13.5px] text-soft">
                A sign in here is one with an ID token: an agent’s token and a
                refresh aren’t. People who may no longer use an app still count,
                and someone deleted doesn’t. Active means a sign in there in the
                last {{ page.apps.days }} days.
            </p>

            <p
                v-if="page.apps.apps.length === 0"
                class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
            >
                No apps are registered yet.
            </p>
            <DataTable v-else label="App usage">
                <thead>
                    <tr>
                        <th>App</th>
                        <th>Active in the last {{ page.apps.days }} days</th>
                        <th>First sign in</th>
                        <th>Latest sign in</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="app in page.apps.apps" :key="app.id">
                        <td>
                            <ULink
                                raw
                                :to="appPath(app.id)"
                                class="rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                            >
                                {{ app.name }}
                            </ULink>
                            <UBadge
                                v-if="app.retired"
                                color="neutral"
                                variant="outline"
                                class="ml-2"
                            >
                                Retired
                            </UBadge>
                        </td>
                        <td class="min-w-48">
                            <ReportBar
                                v-if="app.people > 0"
                                :count="app.active"
                                :total="app.people"
                            />
                            <template v-else>Nobody has signed in yet</template>
                        </td>
                        <td>
                            {{
                                app.firstSignInAt
                                    ? fullDate(app.firstSignInAt)
                                    : 'Never'
                            }}
                        </td>
                        <td>
                            {{
                                app.lastSignInAt
                                    ? fullDate(app.lastSignInAt)
                                    : 'Never'
                            }}
                        </td>
                    </tr>
                </tbody>
            </DataTable>
        </template>
    </template>
</template>
