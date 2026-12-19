<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { Invitation } from '~/types/api';

/**
 * Inviting an address: the answer holds a link that lets it alone make an
 * account, which the page shows once. Nothing is emailed.
 */
const emit = defineEmits<{ invited: [invitation: Invitation] }>();

const open = ref(false);
const form = useForm({ email: '' }, { navigate: go });

async function invite() {
    const answer = await form.post('/api/admin/people/invite');

    if (answer.ok) {
        open.value = false;
        form.reset();
        emit('invited', answer.data as Invitation);
    }
}
</script>

<template>
    <UModal
        v-model:open="open"
        title="Invite someone"
        description="The next page shows a link that lets this address alone make an account. Nothing is emailed: you send it to them."
    >
        <UButton>Invite person</UButton>
        <template #body>
            <form class="flex flex-col gap-5" @submit.prevent="invite">
                <div class="grid gap-2">
                    <label
                        for="invite-email"
                        class="text-[13px] leading-none font-medium text-ink/80"
                    >
                        Work email
                    </label>
                    <UInput
                        id="invite-email"
                        v-model="form.email"
                        name="email"
                        type="email"
                        required
                        autocomplete="off"
                        :aria-invalid="form.errors.email ? true : undefined"
                        :aria-describedby="
                            form.errors.email ? 'invite-email-error' : undefined
                        "
                    />
                    <InputError
                        v-if="form.errors.email"
                        id="invite-email-error"
                        :message="form.errors.email"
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
                        Make the link
                    </UButton>
                </div>
            </form>
        </template>
    </UModal>
</template>
