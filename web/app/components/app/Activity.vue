<script setup lang="ts">
import type { AppPage } from '~/types/api';

/** The app's audit log, newest first, each row with who made it. */
const { page } = defineProps<{ page: AppPage }>();
</script>

<template>
    <p
        v-if="page.activity.length === 0"
        class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
    >
        Nothing recorded for {{ page.app.name }} yet.
    </p>
    <DataTable v-else :label="`Activity of ${page.app.name}`">
        <thead>
            <tr>
                <th>When</th>
                <th>What</th>
                <th>Who</th>
            </tr>
        </thead>
        <tbody>
            <tr v-for="(row, index) in page.activity" :key="index">
                <td class="font-mono text-xs whitespace-nowrap">
                    {{ dateTime(row.at) }}
                </td>
                <td class="text-ink">{{ row.action }}</td>
                <td>{{ row.actor ?? 'The shell or Lanyard' }}</td>
            </tr>
        </tbody>
    </DataTable>
</template>
