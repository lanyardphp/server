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
                <div class="grid gap-2">
                    <label
                        for="new-display-name"
                        class="text-[13px] leading-none font-medium text-ink/80"
                    >
                        Display name
                    </label>
                    <UInput
                        id="new-display-name"
                        v-model="form.display_name"
                        name="display_name"
                        required
                        autocomplete="off"
                        placeholder="Finance"
                        :aria-invalid="
                            form.errors.display_name ? true : undefined
                        "
                        :aria-describedby="
                            form.errors.display_name
                                ? 'new-display-name-error'
                                : undefined
                        "
                    />
                    <InputError
                        v-if="form.errors.display_name"
                        id="new-display-name-error"
                        :message="form.errors.display_name"
                    />
                </div>
                <div class="grid gap-2">
                    <label
                        for="new-name"
                        class="text-[13px] leading-none font-medium text-ink/80"
                    >
                        Name
                    </label>
                    <UInput
                        id="new-name"
                        v-model="form.name"
                        name="name"
                        required
                        autocomplete="off"
                        placeholder="finance"
                        :ui="{ base: 'font-mono' }"
                        :aria-invalid="form.errors.name ? true : undefined"
                        :aria-describedby="
                            form.errors.name
                                ? 'new-name-hint new-name-error'
                                : 'new-name-hint'
                        "
                    />
                    <p id="new-name-hint" class="text-[13px] text-muted-ink">
                        What apps are sent in the groups claim: lowercase
                        letters, digits, - and _. It never changes.
                    </p>
                    <InputError
                        v-if="form.errors.name"
                        id="new-name-error"
                        :message="form.errors.name"
                    />
                </div>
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
