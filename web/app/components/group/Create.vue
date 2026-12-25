<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';

/** A new group, nobody in it and no app assigned to it; its page opens once it's made. */
const { tell } = useChanges();
const open = ref(false);
const form = useForm({ display_name: '', name: '' }, { navigate: go });

async function create() {
    const answer = await form.post('/api/admin/groups');

    if (answer.ok) {
        tell(answer);
        await navigateTo(`/admin/groups/${answer.data.id}`);
    }
}
</script>

<template>
    <UModal
        v-model:open="open"
        title="New group"
        description="Nobody is in it and no app is assigned to it until you add them."
    >
        <UButton>New group</UButton>
        <template #body>
            <form class="flex flex-col gap-5" @submit.prevent="create">
                <Field
                    label="Display name"
                    :error="form.errors.display_name"
                    announce
                >
                    <UInput
                        id="new-display-name"
                        autofocus
                        v-model="form.display_name"
                        name="display_name"
                        required
                        autocomplete="off"
                        placeholder="Finance"
                        class="w-full"
                    />
                </Field>
                <Field
                    label="Name"
                    description="What apps are sent in the groups claim: lowercase letters, digits, - and _. It never changes."
                    :error="form.errors.name"
                    announce
                >
                    <UInput
                        id="new-name"
                        v-model="form.name"
                        name="name"
                        required
                        autocomplete="off"
                        placeholder="finance"
                        :ui="{ base: 'font-mono' }"
                        class="w-full"
                    />
                </Field>
                <FormError :error="form.error" />
                <div class="flex justify-end gap-2">
                    <UButton
                        color="neutral"
                        variant="outline"
                        @click="open = false"
                    >
                        Cancel
                    </UButton>
                    <UButton type="submit" :disabled="form.processing">
                        Create group
                    </UButton>
                </div>
            </form>
        </template>
    </UModal>
</template>
