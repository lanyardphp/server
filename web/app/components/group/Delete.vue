<script setup lang="ts">
import type { ConsoleGroup } from '~/types/api';

/** Deleting the group for good, after a dialog that says who leaves it and what they lose. */
const { group, members, apps } = defineProps<{
    group: ConsoleGroup;
    members: number;
    apps: number;
}>();

const { change } = useChanges();
const sending = ref(false);
const refusal = ref<string>();

const consequence = computed(() =>
    [
        members === 0
            ? 'Nobody is in it.'
            : `The ${plural(members, 'person', 'people')} in it leave it.`,
        apps === 0
            ? 'No app is assigned to it.'
            : 'They lose the apps it gave them, and are signed out of each one they can’t use another way.',
    ].join(' '),
);

async function destroy() {
    sending.value = true;
    const answer = await change(
        'DELETE',
        `/api/admin/groups/${group.id}`,
        {},
        {
            handled: (answer) => !answer.ok && answer.errors.name !== undefined,
        },
    );
    sending.value = false;

    if (answer.ok) {
        await navigateTo('/admin/groups');
    } else {
        refusal.value = answer.errors.name;
    }
}
</script>

<template>
    <section
        :aria-label="`Delete ${group.displayName}`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line px-5 py-4"
    >
        <div class="flex max-w-[46ch] flex-col gap-1">
            <h2 class="text-[17px]">Delete {{ group.displayName }}</h2>
            <p class="text-[13.5px] text-muted-ink">
                Ends every membership and takes it off every app, for good.
            </p>
        </div>
        <UModal :title="`Delete ${group.displayName}?`">
            <UButton color="neutral" variant="outline">Delete group…</UButton>
            <template #description>
                {{ consequence }} Apps are no longer sent
                <span class="font-mono">{{ group.name }}</span> in the groups
                claim. Its history in the audit log stays.
            </template>
            <template v-if="refusal" #body>
                <InputError :message="refusal" />
            </template>
            <template #footer="{ close }">
                <UButton color="neutral" variant="outline" @click="close">
                    Cancel
                </UButton>
                <UButton
                    color="neutral"
                    variant="outline"
                    :disabled="sending"
                    @click="destroy"
                >
                    Delete {{ group.displayName }}
                </UButton>
            </template>
        </UModal>
    </section>
</template>
