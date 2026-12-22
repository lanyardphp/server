<script setup lang="ts">
import type { PersonPage } from '~/types/api';

/**
 * Their failures in a row at signing in, and unlocking them: a few in a
 * minute lock them out for a while, longer each time, in a lock the
 * console can't list, and enough refuse a method until it's unlocked.
 */
const { person, failures } = defineProps<{
    person: PersonPage['person'];
    failures: PersonPage['failures'];
}>();
const emit = defineEmits<{ changed: [] }>();

const { change } = useChanges();
const open = ref(false);
const sending = ref(false);

async function unlock() {
    sending.value = true;
    const answer = await change(
        'POST',
        `/api/admin/people/${encodeURIComponent(person.id)}/unlock`,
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
        :aria-label="`Unlock ${person.name}`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line px-5 py-4"
    >
        <div class="flex max-w-[52ch] flex-col gap-1">
            <h2 class="text-[17px]">Failed sign-ins</h2>
            <p v-if="failures.length === 0" class="text-[13.5px] text-soft">
                No failed sign-ins in a row.
            </p>
            <ul v-else class="flex flex-col gap-1 text-[13.5px] text-soft">
                <li v-for="(failure, index) in failures" :key="index">
                    <b class="font-semibold text-ink">{{
                        factorTitle(failure.factor)
                    }}</b>
                    · {{ failure.inARow }} in a row
                    <span class="text-muted-ink"
                        >· the last {{ ago(failure.lastAt) }}</span
                    >
                    <template v-if="failure.refused">
                        · refused until unlocked</template
                    >
                </li>
            </ul>
            <p class="text-[13.5px] text-muted-ink">
                A few in a minute lock them out for a while, longer each time.
                Unlocking lets them try again now, and lifts a lock a risk check
                placed.
            </p>
        </div>
        <UModal
            v-model:open="open"
            :title="`Unlock ${person.name}?`"
            description="Each way of signing in they’re refused works again, and whoever has been guessing gets new tries. Make sure it’s them asking."
        >
            <UButton color="neutral" variant="outline">Unlock…</UButton>
            <template #footer>
                <UButton
                    color="neutral"
                    variant="outline"
                    @click="open = false"
                >
                    Cancel
                </UButton>
                <UButton :disabled="sending" @click="unlock">
                    Unlock {{ person.name }}
                </UButton>
            </template>
        </UModal>
    </section>
</template>
