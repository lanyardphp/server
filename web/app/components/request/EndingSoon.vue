<script setup lang="ts">
import type { EndingAccess } from '~/types/api';

/** People's own access and memberships that end in the next 30 days, each with Extend where the admin may. */
const { ending } = defineProps<{ ending: EndingAccess[] }>();
const emit = defineEmits<{ extended: [] }>();
</script>

<template>
    <ConsolePanel title="Access ending soon">
        <p class="-mt-1 text-[13.5px] text-muted-ink">
            Removed when it ends by
            <code
                class="rounded-[5px] bg-paper px-1.5 py-px font-mono text-[12.5px] text-soft"
                >lanyard:sweep</code
            >; the person is signed out of that app.
        </p>
        <p v-if="ending.length === 0" class="text-[13.5px] text-soft">
            No access ends in the next 30 days.
        </p>
        <DataTable v-else label="Access ending soon">
            <thead>
                <tr>
                    <th>Person</th>
                    <th>App</th>
                    <th>Given by</th>
                    <th>Why</th>
                    <th>Ends</th>
                    <th><span class="sr-only">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="row in ending"
                    :key="`${row.personId} ${row.appId ?? `group ${row.groupId}`}`"
                >
                    <td>
                        <div class="font-semibold text-ink">
                            {{ row.person }}
                        </div>
                        <div
                            v-if="row.email"
                            class="text-[12.5px] text-muted-ink"
                        >
                            {{ row.email }}
                        </div>
                    </td>
                    <td>{{ row.app ?? '—' }}</td>
                    <td>
                        {{
                            row.group
                                ? `Group: ${row.group}`
                                : (row.givenBy ?? '—')
                        }}
                    </td>
                    <td>{{ row.why ?? '—' }}</td>
                    <td class="font-mono text-xs whitespace-nowrap">
                        {{ dateTime(row.until) }}
                    </td>
                    <td class="text-right">
                        <RequestExtend
                            v-if="row.canExtend"
                            :row="row"
                            @extended="emit('extended')"
                        />
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </ConsolePanel>
</template>
