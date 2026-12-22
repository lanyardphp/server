<script setup lang="ts">
import type { AppDetail } from '~/types/api';

/** Retiring the app for good, after a dialog that says what it ends. */
const { app } = defineProps<{ app: AppDetail }>();
const emit = defineEmits<{ changed: [] }>();

const { change } = useChanges();
const open = ref(false);
const sending = ref(false);

async function retire() {
    sending.value = true;
    const answer = await change('POST', `/api${appPath(app.id)}/retire`);
    sending.value = false;

    if (answer.ok) {
        open.value = false;
        emit('changed');
    }
}
</script>

<template>
    <section
        :aria-label="`Retire ${app.name}`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line px-5 py-4"
    >
        <div class="flex max-w-[46ch] flex-col gap-1">
            <h2 class="text-[17px]">Retire {{ app.name }}</h2>
            <p class="text-[13.5px] text-muted-ink">
                Signs everyone out of {{ app.name }} and stops new sign-ins, for
                good. Its history and access records stay.
            </p>
        </div>
        <UModal
            v-model:open="open"
            :title="`Retire ${app.name}?`"
            :description="`Everyone signed in to ${app.name} is signed out, its tokens stop working and its stream goes. It never signs anyone in again: to bring it back, register a new app, with a new client ID. Its history, access records and audit log stay.`"
        >
            <UButton color="neutral" variant="outline">Retire app…</UButton>
            <template #footer>
                <UButton
                    color="neutral"
                    variant="outline"
                    @click="open = false"
                >
                    Cancel
                </UButton>
                <UButton
                    color="neutral"
                    variant="outline"
                    :disabled="sending"
                    @click="retire"
                >
                    Retire {{ app.name }}
                </UButton>
            </template>
        </UModal>
    </section>
</template>
