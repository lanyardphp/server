<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ConsoleGroup } from '~/types/api';

/** A new display name; the name the groups claim sends stays. */
const { group } = defineProps<{ group: ConsoleGroup }>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const form = useForm({ display_name: group.displayName }, { navigate: go });

async function rename() {
    const answer = await form.patch(`/api/admin/groups/${group.id}`);

    if (answer.ok) {
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <ConsolePanel title="Name">
        <form class="flex flex-col gap-3" @submit.prevent="rename">
            <Field
                label="Display name"
                :description="`Apps are still sent ${group.name} in the groups claim.`"
                :error="form.errors.display_name"
            >
                <UInput
                    id="display_name"
                    v-model="form.display_name"
                    name="display_name"
                    required
                    autocomplete="off"
                    class="w-full"
                />
            </Field>
            <FormError :error="form.error" />
            <UButton
                type="submit"
                :disabled="form.processing"
                class="self-start"
            >
                Rename
            </UButton>
        </form>
    </ConsolePanel>
</template>
