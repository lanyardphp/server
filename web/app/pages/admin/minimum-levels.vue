<script setup lang="ts">
import type { MinimumLevelsPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Minimum levels' });

/**
 * The least level people sign in at: the provider's, read only, then each
 * app's and group's, each changed with "Apply now" on its own page. A
 * sign-in meets every one that holds it.
 */
const { data: page, refused } = await useConsolePage<MinimumLevelsPage>();
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Minimum levels">
            The least level someone signs in at. A sign-in meets the provider’s,
            the app’s and that of each group they’re in.
        </ConsoleHeading>

        <ConsolePanel title="Provider">
            <template v-if="page.provider.acr" #aside>
                <UBadge>{{ page.provider.acr }}</UBadge>
            </template>
            <p class="max-w-[70ch] text-[13.5px] text-soft">
                {{
                    page.provider.acr
                        ? `Everyone signs in to every app at ${page.provider.acr} or above.`
                        : 'None: each app and group sets its own.'
                }}
                It comes from
                <InlineCode>{{ page.provider.variable }}</InlineCode> in the
                environment, so it changes with a deploy, not here;
                <InlineCode>php artisan lanyard:apply-minimum</InlineCode> then
                holds everyone to it at once.
            </p>
        </ConsolePanel>

        <div class="flex flex-col gap-3">
            <h2 class="text-xl">Apps</h2>
            <p class="text-[13.5px] text-muted-ink">
                Changed on an app’s Sign-in tab.
            </p>
            <p v-if="page.apps.length === 0" class="text-[13.5px] text-soft">
                No apps yet.
            </p>
            <DataTable v-else label="Apps’ minimum levels">
                <thead>
                    <tr>
                        <th>App</th>
                        <th>Minimum level</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="app in page.apps" :key="app.id">
                        <td>
                            <ULink
                                raw
                                :to="appPath(app.id, 'sign-in')"
                                class="rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                                >{{ app.name }}</ULink
                            >
                        </td>
                        <td>
                            <UBadge v-if="app.minAcr">{{ app.minAcr }}</UBadge>
                            <template v-else>None of its own</template>
                        </td>
                    </tr>
                </tbody>
            </DataTable>
        </div>

        <div class="flex flex-col gap-3">
            <h2 class="text-xl">Groups</h2>
            <p class="text-[13.5px] text-muted-ink">
                Changed on a group’s page; it holds its members at every app.
            </p>
            <p v-if="page.groups.length === 0" class="text-[13.5px] text-soft">
                No groups yet.
            </p>
            <DataTable v-else label="Groups’ minimum levels">
                <thead>
                    <tr>
                        <th>Group</th>
                        <th>Minimum level</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="group in page.groups" :key="group.id">
                        <td>
                            <ULink
                                raw
                                :to="`/admin/groups/${group.id}`"
                                class="rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                                >{{ group.displayName }}</ULink
                            >
                        </td>
                        <td>
                            <UBadge v-if="group.minAcr">{{
                                group.minAcr
                            }}</UBadge>
                            <template v-else>None of its own</template>
                        </td>
                    </tr>
                </tbody>
            </DataTable>
        </div>
    </template>
</template>
