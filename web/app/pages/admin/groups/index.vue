<script setup lang="ts">
import type { GroupsPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Groups' });

/**
 * Every group, by name, with how many are in it, the apps it's assigned
 * to and its minimum level; each name leads to the group's page. An access
 * admin over everything, or an owner, creates one from here.
 */
const { data: page, refused } = await useConsolePage<GroupsPage>();
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <div class="flex flex-wrap items-end justify-between gap-4">
            <ConsoleHeading title="Groups">
                Groups of people. An app assigned to a group lets its members
                in, and apps may be sent the groups someone is in.
            </ConsoleHeading>
            <GroupCreate v-if="page.canManage" />
        </div>

        <p
            v-if="page.groups.length === 0"
            class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
        >
            No groups yet.
        </p>
        <DataTable v-else label="Groups">
            <thead>
                <tr>
                    <th>Group</th>
                    <th>Members</th>
                    <th>Assigned apps</th>
                    <th>Minimum level</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="group in page.groups" :key="group.id">
                    <td>
                        <ULink
                            raw
                            :to="`/admin/groups/${group.id}`"
                            class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >
                            {{ group.displayName }}
                        </ULink>
                        <div class="font-mono text-xs text-muted-ink">
                            {{ group.name }}
                        </div>
                    </td>
                    <td class="font-mono text-xs">{{ group.members }}</td>
                    <td>{{ group.apps.join(', ') || 'None' }}</td>
                    <td>
                        <UBadge v-if="group.minAcr">{{ group.minAcr }}</UBadge>
                        <template v-else>None of its own</template>
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </template>
</template>
