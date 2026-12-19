<script setup lang="ts">
import type { Session } from '@entity/keyring/vue-headless';
import type { PersonPage } from '~/types/api';

/**
 * Where the person is signed in. An access admin who may ends one session,
 * or, after a dialog that says what follows, every one of them.
 */
const { page } = defineProps<{ page: PersonPage }>();
const emit = defineEmits<{ changed: [] }>();

const { change } = useChanges();
const everywhere = ref(false);
const sending = ref(false);

const sessions = computed(
    () => `/api/admin/people/${encodeURIComponent(page.person.id)}/sessions`,
);

function endSession(session: Session) {
    return end(`${sessions.value}/${encodeURIComponent(session.id)}`);
}

function endEverywhere() {
    return end(sessions.value);
}

async function end(url: string) {
    sending.value = true;
    const answer = await change('DELETE', url);
    sending.value = false;

    if (answer.ok) {
        everywhere.value = false;
        emit('changed');
    }
}
</script>

<template>
    <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-xl">Where they’re signed in</h2>
            <UModal
                v-if="page.canEndSessions && page.sessions.length > 0"
                v-model:open="everywhere"
                :title="`Sign ${page.person.name} out everywhere?`"
                description="Every browser they’re signed in on is signed out, and of each app it signed them in to. No browser stays remembered or trusted, and an email change they started is cancelled."
            >
                <UButton color="neutral" variant="outline">
                    Sign out everywhere…
                </UButton>
                <template #footer>
                    <UButton
                        color="neutral"
                        variant="outline"
                        @click="everywhere = false"
                    >
                        Cancel
                    </UButton>
                    <UButton :disabled="sending" @click="endEverywhere">
                        Sign out everywhere
                    </UButton>
                </template>
            </UModal>
        </div>
        <p v-if="page.sessions.length === 0" class="text-[13.5px] text-soft">
            Signed in nowhere right now.
        </p>
        <DataTable v-else label="Where they’re signed in">
            <thead>
                <tr>
                    <th>Browser</th>
                    <th>IP address</th>
                    <th>Signed in</th>
                    <th>Last active</th>
                    <th v-if="page.canEndSessions">
                        <span class="sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="session in page.sessions" :key="session.id">
                    <td>
                        {{ session.name ?? 'Unknown browser' }}
                        <span v-if="session.remembered" class="text-muted-ink">
                            · remembered</span
                        >
                        <template v-if="session.current">
                            {{ ' ' }}<UBadge>This session</UBadge>
                        </template>
                    </td>
                    <td class="font-mono text-xs">
                        {{ session.ip ?? 'Unknown' }}
                    </td>
                    <td
                        class="font-mono text-xs"
                        :title="fullDate(session.signedInAt)"
                    >
                        {{ dateTime(session.signedInAt) }}
                    </td>
                    <td :title="fullDate(session.lastActiveAt)">
                        {{ ago(session.lastActiveAt) }}
                    </td>
                    <td v-if="page.canEndSessions" class="text-right">
                        <UButton
                            color="neutral"
                            variant="outline"
                            size="sm"
                            :disabled="sending"
                            @click="endSession(session)"
                        >
                            End session<span class="sr-only">
                                on
                                {{ session.name ?? 'an unknown browser' }}</span
                            >
                        </UButton>
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </div>
</template>
