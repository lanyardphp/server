<script setup lang="ts">
import type { AppPage } from '~/types/api';

/**
 * Who the app admits: everyone, or the groups and people given access,
 * each until when. On the Access tab (`editable`) an access admin takes a
 * group's or a person's access away, after a dialog that says what follows.
 */
const { page, editable = false } = defineProps<{
    page: AppPage;
    editable?: boolean;
}>();
const emit = defineEmits<{ changed: [] }>();

const { change } = useChanges();
const removing = ref<string | null>(null);
const sending = ref(false);

const rows = computed(() => [
    ...page.who.groups.map((group) => ({
        key: `group ${group.id}`,
        name: group.name,
        what: 'group',
        until: group.until,
        remove:
            editable && page.can.manageAccess
                ? `/api${appPath(page.app.id)}/groups/${group.id}`
                : null,
        consequence: `Its members are signed out of ${page.app.name}, each unless they may use it another way.`,
    })),
    ...page.who.people.map((person) => ({
        key: `person ${person.id}`,
        name: person.name,
        what: 'on their own',
        until: person.until,
        remove:
            editable && person.canRemove
                ? `/api${appPath(page.app.id)}/people/${person.id}`
                : null,
        consequence: `They’re signed out of ${page.app.name}, unless they may use it another way.`,
    })),
]);

/** What the panel says in place of a list: everyone, an agent's consents, a retired app's nobody, or nobody yet. */
const summary = computed(() => {
    const { app } = page;

    if (app.everyone && !app.retired && !app.metadataDocument) {
        return `Everyone may use ${app.name}.`;
    }

    if (
        !app.retired &&
        !app.everyone &&
        !app.metadataDocument &&
        rows.value.length === 0
    ) {
        return `${app.access}: nobody has been given access yet.`;
    }

    return app.access;
});

const listed = computed(
    () =>
        !page.app.retired &&
        !page.app.everyone &&
        !page.app.metadataDocument &&
        rows.value.length > 0,
);

async function takeAway(url: string) {
    sending.value = true;
    const answer = await change('DELETE', url);
    sending.value = false;

    if (answer.ok) {
        removing.value = null;
        emit('changed');
    }
}
</script>

<template>
    <ConsolePanel title="Who has access">
        <ul
            v-if="listed"
            class="rounded-field border border-line bg-paper text-[13.5px]"
        >
            <li
                v-for="row in rows"
                :key="row.key"
                class="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-3.5 py-2.5 last:border-b-0"
            >
                <span>
                    <b class="font-semibold text-ink">{{ row.name }}</b>
                    {{ ' ' }}
                    <span class="text-muted-ink">{{ row.what }}</span>
                </span>
                <span class="flex items-center gap-3">
                    <span
                        v-if="row.until"
                        class="font-mono text-xs text-muted-ink"
                    >
                        until {{ when(row.until) }}
                    </span>
                    <UModal
                        v-if="row.remove"
                        :open="removing === row.key"
                        :title="`Take away ${row.name}’s access to ${page.app.name}?`"
                        :description="row.consequence"
                        @update:open="removing = $event ? row.key : null"
                    >
                        <UButton color="neutral" variant="outline" size="sm">
                            Remove…<span class="sr-only"> {{ row.name }}</span>
                        </UButton>
                        <template #footer>
                            <UButton
                                color="neutral"
                                variant="outline"
                                @click="removing = null"
                            >
                                Cancel
                            </UButton>
                            <UButton
                                color="neutral"
                                variant="outline"
                                :disabled="sending"
                                @click="takeAway(row.remove)"
                            >
                                Take away access
                            </UButton>
                        </template>
                    </UModal>
                </span>
            </li>
        </ul>
        <p v-else class="text-[13.5px] text-soft">{{ summary }}</p>
        <p v-if="!page.app.retired" class="text-[13.5px] text-muted-ink">
            {{
                page.app.requestable
                    ? 'Others may ask for access.'
                    : 'Nobody may ask for access.'
            }}
            <template v-if="page.waiting > 0">
                <ULink
                    raw
                    to="/admin/requests"
                    class="text-link underline-offset-3 hover:underline"
                    >{{
                        plural(page.waiting, 'request', 'requests')
                    }}
                    waiting</ULink
                >.
            </template>
        </p>
    </ConsolePanel>
</template>
