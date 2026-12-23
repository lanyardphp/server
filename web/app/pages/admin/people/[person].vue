<script setup lang="ts">
import type { PersonPage } from '~/types/api';

definePageMeta({ layout: 'admin' });

/**
 * One person in the console: their groups and the apps they're assigned
 * to, the apps they've signed in to, where they're signed in (each of
 * which an access admin may end), their sign-in methods and Keyring's log
 * of their account. An access admin over everything, or an owner, unlocks
 * them, resets their sign-in methods, offboards them, or lets someone
 * offboarded sign in again; offboarding someone who can't sign in again
 * finishes what a failure left.
 */
const { data: page, refused, reload } = await useConsolePage<PersonPage>();

useHead({ title: () => page.value?.person.name ?? 'Person' });

const joined = computed(() =>
    page.value?.person.joinedAt
        ? new Date(page.value.person.joinedAt).toLocaleDateString([], {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
          })
        : null,
);

/** Each method by kind, and its own name where that says more than the kind ("Recovery codes"). */
const methods = computed(() =>
    (page.value?.factors ?? []).map((factor) => ({
        ...factor,
        kind: factorTitle(factor.factor),
        named:
            factor.name !== null &&
            !factor.name
                .toLowerCase()
                .startsWith(factorName(factor.factor).toLowerCase()),
    })),
);
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <nav aria-label="Breadcrumb" class="text-[13.5px] text-muted-ink">
            <ULink
                raw
                to="/admin/people"
                class="text-soft underline underline-offset-3"
                >People</ULink
            >
            <span aria-hidden="true"> / </span>{{ page.person.name }}
        </nav>

        <div class="flex flex-col gap-1">
            <h1 class="text-[34px] leading-[1.08]">{{ page.person.name }}</h1>
            <div
                class="flex flex-wrap items-center gap-2 text-sm text-muted-ink"
            >
                {{ page.person.email }}
                <UBadge color="neutral" variant="outline">{{
                    page.person.verified ? 'Address verified' : 'Not verified'
                }}</UBadge>
                <UBadge
                    v-if="page.person.disabledAt"
                    color="neutral"
                    variant="outline"
                    >Can’t sign in since
                    {{ dateTime(page.person.disabledAt) }}</UBadge
                >
                <span v-if="joined">Joined {{ joined }}</span>
            </div>
        </div>

        <div
            class="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5"
        >
            <ConsolePanel title="Groups">
                <p
                    v-if="page.groups.length === 0"
                    class="text-[13.5px] text-soft"
                >
                    In no group.
                </p>
                <ul
                    v-else
                    class="flex flex-col gap-1.5 text-[13.5px] text-soft"
                >
                    <li v-for="group in page.groups" :key="group.name">
                        <b class="font-semibold text-ink">{{ group.name }}</b>
                        {{ ' ' }}
                        <span class="text-muted-ink">{{
                            lasts(group.until)
                        }}</span>
                    </li>
                </ul>
            </ConsolePanel>
            <ConsolePanel title="Assigned apps">
                <p
                    v-if="page.assignments.length === 0"
                    class="text-[13.5px] text-soft"
                >
                    No app of their own: any they use comes through a group or
                    is open to everyone.
                </p>
                <ul
                    v-else
                    class="flex flex-col gap-1.5 text-[13.5px] text-soft"
                >
                    <li
                        v-for="assignment in page.assignments"
                        :key="assignment.appId"
                    >
                        <ULink
                            raw
                            :to="appPath(assignment.appId)"
                            class="rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                            >{{ assignment.app }}</ULink
                        >
                        {{ ' ' }}
                        <span class="text-muted-ink">{{
                            lasts(assignment.until)
                        }}</span>
                    </li>
                </ul>
            </ConsolePanel>
            <ConsolePanel title="Sign-in methods">
                <ul class="flex flex-col gap-1.5 text-[13.5px] text-soft">
                    <li><b class="font-semibold text-ink">Password</b></li>
                    <li v-for="(method, index) in methods" :key="index">
                        <b class="font-semibold text-ink">{{ method.kind }}</b>
                        <template v-if="method.named">
                            · {{ method.name }}</template
                        >
                        <span class="text-muted-ink">
                            <template v-if="method.createdAt">
                                · added {{ when(method.createdAt) }}</template
                            >
                            · last used {{ ago(method.lastUsedAt) }}
                        </span>
                    </li>
                </ul>
            </ConsolePanel>
        </div>

        <div class="flex flex-col gap-3">
            <h2 class="text-xl">Apps signed in to</h2>
            <p v-if="page.grants.length === 0" class="text-[13.5px] text-soft">
                They haven’t signed in to an app yet.
            </p>
            <DataTable v-else label="Apps signed in to">
                <thead>
                    <tr>
                        <th>App</th>
                        <th>First sign-in</th>
                        <th>Last sign-in</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="grant in page.grants" :key="grant.appId">
                        <td>
                            <ULink
                                raw
                                :to="appPath(grant.appId)"
                                class="rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                                >{{ grant.app }}</ULink
                            >
                        </td>
                        <td class="font-mono text-xs">
                            {{ dateTime(grant.firstSignedInAt) }}
                        </td>
                        <td class="font-mono text-xs">
                            {{ dateTime(grant.lastSignedInAt) }}
                        </td>
                    </tr>
                </tbody>
            </DataTable>
        </div>

        <PersonSessions :page="page" @changed="reload" />

        <ActivityLog :activity="page.log" :person="page.person.name" />

        <PersonUnlock
            v-if="page.canUnlock"
            :person="page.person"
            :failures="page.failures"
            @changed="reload"
        />

        <PersonResetFactors
            v-if="page.canResetFactors"
            :person="page.person"
            @changed="reload"
        />

        <template v-if="page.canOffboard">
            <PersonEnable
                v-if="page.person.disabledAt"
                :person="page.person"
                @changed="reload"
            />
            <PersonOffboard :person="page.person" @changed="reload" />
        </template>
    </template>
</template>
