<script setup lang="ts">
import type { ActivationRole } from '~/types/api';

/** Ending one of the admin's own active roles before its time, after a dialog that says what that does; the button names the role, as several can be active. */
const { role } = defineProps<{ role: ActivationRole }>();
const emit = defineEmits<{ ended: [] }>();

const { change } = useChanges();
const open = ref(false);
const sending = ref(false);

async function end() {
    sending.value = true;
    const answer = await change('DELETE', `/api/admin/activate/${role.id}`);
    sending.value = false;

    if (answer.ok) {
        open.value = false;
        emit('ended');
    }
}
</script>

<template>
    <UModal
        v-model:open="open"
        :title="`End ${role.label} now?`"
        :description="`What ${role.label} lets you do in the console stops now, and the console closes while none of your roles is active. Taking it again asks for a reason and a recent check again.`"
    >
        <UButton
            color="neutral"
            variant="outline"
            size="sm"
            :aria-label="`End now, ${role.label}`"
            >End now</UButton
        >
        <template #footer="{ close }">
            <UButton color="neutral" variant="outline" @click="close">
                Cancel
            </UButton>
            <UButton
                color="neutral"
                variant="outline"
                :disabled="sending"
                @click="end"
            >
                End {{ role.label }}
            </UButton>
        </template>
    </UModal>
</template>
