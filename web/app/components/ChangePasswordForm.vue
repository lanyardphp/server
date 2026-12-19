<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';

/**
 * PUT /api/user/password. It signs out the other sessions too, and lifts
 * a hold that kept the person here until the password changed.
 */
const { cancellable } = defineProps<{
    /** False while the password has to change before going on. */
    cancellable: boolean;
}>();

const emit = defineEmits<{ changed: []; cancel: [] }>();

const form = useForm(
    { current_password: '', password: '', password_confirmation: '' },
    { navigate: go },
);
const { tell } = useChanges();

async function save() {
    const answer = await form.put('/api/user/password');

    form.reset('current_password', 'password', 'password_confirmation');

    if (answer.ok) {
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <form class="space-y-4" @submit.prevent="save">
        <p class="text-sm text-muted-ink">
            Use at least 15 characters, or 8 once you have a second factor. Your
            other sessions are signed out.
        </p>

        <Field label="Current password" :error="form.errors.current_password">
            <PasswordInput
                v-model="form.current_password"
                name="current_password"
                size="lg"
                class="w-full"
                autocomplete="current-password"
                :autofocus="cancellable"
            />
        </Field>

        <Field label="New password" :error="form.errors.password">
            <PasswordInput
                v-model="form.password"
                name="password"
                size="lg"
                class="w-full"
                autocomplete="new-password"
            />
        </Field>

        <Field label="Confirm new password">
            <PasswordInput
                v-model="form.password_confirmation"
                name="password_confirmation"
                size="lg"
                class="w-full"
                autocomplete="new-password"
            />
        </Field>

        <InputError v-if="form.error" :message="form.error" />

        <div class="flex gap-2">
            <UButton type="submit" size="lg" :disabled="form.processing">
                Save
            </UButton>
            <UButton
                v-if="cancellable"
                type="button"
                variant="ghost"
                size="lg"
                @click="emit('cancel')"
            >
                Cancel
            </UButton>
        </div>
    </form>
</template>
