<script setup lang="ts">
import type { PersonPage } from '~/types/api';

/** Letting someone offboarded sign in again, with nothing offboarding took given back. */
const { person } = defineProps<{ person: PersonPage['person'] }>();
const emit = defineEmits<{ changed: [] }>();

const { change } = useChanges();
const open = ref(false);
const sending = ref(false);

async function enable() {
    sending.value = true;
    const answer = await change(
        'POST',
        `/api/admin/people/${encodeURIComponent(person.id)}/enable`,
    );
    sending.value = false;

    if (answer.ok) {
        open.value = false;
        emit('changed');
    }
}
</script>

<template>
    <section
        :aria-label="`Let ${person.name} sign in again`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line px-5 py-4"
    >
        <div class="flex max-w-[52ch] flex-col gap-1">
            <h2 class="text-[17px]">{{ person.name }} can’t sign in</h2>
            <p class="text-[13.5px] text-muted-ink">
                They were offboarded. Letting them sign in again gives back no
                group, app or role.
            </p>
        </div>
        <UModal
            v-model:open="open"
            :title="`Let ${person.name} sign in again?`"
            description="They can sign in with the sign-in methods they had, and use only what’s open to everyone until someone gives them more."
        >
            <UButton color="neutral" variant="outline">
                Let them sign in again…
            </UButton>
            <template #footer>
                <UButton
                    color="neutral"
                    variant="outline"
                    @click="open = false"
                >
                    Cancel
                </UButton>
                <UButton :disabled="sending" @click="enable">
                    Let them sign in
                </UButton>
            </template>
        </UModal>
    </section>
</template>
