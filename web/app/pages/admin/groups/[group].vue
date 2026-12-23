<script setup lang="ts">
import type { GroupPage } from '~/types/api';

definePageMeta({ layout: 'admin' });

/**
 * One group in the console: its members with when each membership ends,
 * the apps it's assigned to and its minimum level. An access admin over
 * the group adds and removes members, sets its minimum level and starts a
 * review of its members here; one over everything, or an owner, renames or
 * deletes it.
 */
const { data: page, refused, reload } = await useConsolePage<GroupPage>();

useHead({ title: () => page.value?.group.displayName ?? 'Group' });
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <nav aria-label="Breadcrumb" class="text-[13.5px] text-muted-ink">
            <ULink
                raw
                to="/admin/groups"
                class="text-soft underline underline-offset-3"
                >Groups</ULink
            >
            <span aria-hidden="true"> / </span>{{ page.group.displayName }}
        </nav>

        <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="flex flex-col gap-1">
                <h1 class="text-[34px] leading-[1.08]">
                    {{ page.group.displayName }}
                </h1>
                <div
                    class="flex flex-wrap items-center gap-2 text-sm text-muted-ink"
                >
                    <span class="font-mono text-xs">{{ page.group.name }}</span>
                    <UBadge v-if="page.group.minAcr"
                        >{{ page.group.minAcr }} floor</UBadge
                    >
                </div>
            </div>
            <ReviewStart
                v-if="page.canReview"
                :of="{ kind: 'group', scopeId: page.group.id }"
                :name="page.group.displayName"
            />
        </div>

        <div
            class="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-start gap-5"
        >
            <ConsolePanel title="Assigned apps">
                <p
                    v-if="page.apps.length === 0"
                    class="text-[13.5px] text-soft"
                >
                    No app is assigned to {{ page.group.displayName }}.
                </p>
                <ul
                    v-else
                    class="flex flex-col gap-1.5 text-[13.5px] text-soft"
                >
                    <li v-for="assignment in page.apps" :key="assignment.appId">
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
            <ConsolePanel title="Minimum level">
                <p class="text-[13.5px] text-soft">
                    {{
                        page.group.minAcr
                            ? `Its members sign in to every app at ${page.group.minAcr} or above.`
                            : 'None of its own: its members sign in at the level each app asks for.'
                    }}
                </p>
                <GroupMinimumLevel
                    v-if="page.canChangeMinimum"
                    :group="page.group"
                    :levels="page.levels"
                    @changed="reload"
                />
            </ConsolePanel>
            <GroupRename
                v-if="page.canManage"
                :group="page.group"
                @changed="reload"
            />
        </div>

        <GroupMembers :page="page" @changed="reload" />

        <GroupDelete
            v-if="page.canManage"
            :group="page.group"
            :members="page.members.length"
            :apps="page.apps.length"
        />
    </template>
</template>
