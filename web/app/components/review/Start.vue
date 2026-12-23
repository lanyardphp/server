<script setup lang="ts">
import type { ConsoleReview } from '~/types/api';

/**
 * A new review of a group's members or of the people an app is given to,
 * after a dialog that says what it is; its page opens once it's made.
 * "Review again" starts the next one of the same group or app.
 */
const {
    of,
    name,
    label = 'Start a review…',
} = defineProps<{
    of: Pick<ConsoleReview, 'kind' | 'scopeId'>;
    name: string;
    label?: string;
}>();

const { change } = useChanges();
const open = ref(false);
const sending = ref(false);

async function start() {
    sending.value = true;
    const answer = await change<{ id: number }>('POST', reviewsUrl(of));
    sending.value = false;

    if (answer.ok) {
        open.value = false;
        await navigateTo(`/admin/reviews/${answer.data.id}`);
    }
}
</script>

<template>
    <UModal
        v-model:open="open"
        :title="`Review ${name}?`"
        :description="`${of.kind === 'group' ? `Each of its members` : `Each person given it, not through a group,`} is listed to keep or remove, and a removal needs a reason. After 14 days the review ends, and whoever is unanswered keeps their access.`"
    >
        <UButton color="neutral" variant="outline">{{ label }}</UButton>
        <template #footer>
            <UButton color="neutral" variant="outline" @click="open = false">
                Cancel
            </UButton>
            <UButton :disabled="sending" @click="start">Start review</UButton>
        </template>
    </UModal>
</template>
