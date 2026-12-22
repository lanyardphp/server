<script setup lang="ts">
import { routes } from '@entity/keyring/vue-headless';

/**
 * Shows recovery codes once. Fresh codes from "Make new codes" only
 * replace the old ones once the person says they saved them, so only the
 * button closes it then.
 */
const { recovery, signOutOthers } = defineProps<{
    recovery: { codes: string[]; enrollment?: Record<string, any> } | null;
    /** Also end the account's other sessions when a new set is saved. */
    signOutOthers: boolean;
}>();

/** With where to carry on, when saving a new set says. */
const emit = defineEmits<{ close: [continueTo: string | undefined] }>();

const { change } = useChanges();
const saving = ref(false);

async function done() {
    if (recovery?.enrollment === undefined) {
        emit('close', undefined);

        return;
    }

    saving.value = true;
    const saved = await change<{ continue?: string }>(
        'POST',
        routes.confirmEnrollment('recovery'),
        { sign_out_others: signOutOthers },
        { quiet: true },
    );
    saving.value = false;

    if (saved.ok) {
        useToast().add({ title: 'New recovery codes saved.' });
        emit('close', saved.data.continue);
    }
}
</script>

<template>
    <UModal
        :open="recovery !== null"
        title="Save your recovery codes"
        description="Each code works once. Keep them somewhere safe, like a password manager. They get you in if you lose your other sign-in methods."
        :dismissible="false"
        :close="false"
    >
        <template #body>
            <ul
                class="grid gap-2 rounded-lg bg-ground-2 p-4 font-mono text-xs sm:text-sm"
            >
                <li v-for="code in recovery?.codes" :key="code">{{ code }}</li>
            </ul>
        </template>
        <template #footer>
            <CopyButton
                :value="recovery?.codes.join('\n') ?? ''"
                label="recovery codes"
            />
            <UButton :disabled="saving" @click="done">
                <Spinner v-if="saving" />
                I’ve saved these
            </UButton>
        </template>
    </UModal>
</template>
