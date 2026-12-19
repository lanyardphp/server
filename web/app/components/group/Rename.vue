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
            <div class="grid gap-2">
                <label
                    for="display_name"
                    class="text-[13px] leading-none font-medium text-ink/80"
                >
                    Display name
                </label>
                <UInput
                    id="display_name"
                    v-model="form.display_name"
                    name="display_name"
                    required
                    autocomplete="off"
                    :aria-invalid="form.errors.display_name ? true : undefined"
                    :aria-describedby="
                        form.errors.display_name
                            ? 'display_name-hint display_name-error'
                            : 'display_name-hint'
                    "
                />
                <p id="display_name-hint" class="text-[13px] text-muted-ink">
                    Apps are still sent
                    <span class="font-mono">{{ group.name }}</span> in the
                    groups claim.
                </p>
                <InputError
                    v-if="form.errors.display_name"
                    id="display_name-error"
                    :message="form.errors.display_name"
                />
            </div>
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
