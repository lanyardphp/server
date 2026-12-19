<script setup lang="ts">
/**
 * The current password, which adding a method takes until the account has
 * a second factor it has had for a week. Open while `factor` names the
 * method being added.
 */
const { factor } = defineProps<{ factor: string | null }>();

const emit = defineEmits<{
    submit: [factor: string, password: string];
    cancel: [];
}>();

const password = ref('');

function submit() {
    if (factor !== null) {
        emit('submit', factor, password.value);
        password.value = '';
    }
}

function close(open: boolean) {
    if (!open) {
        password.value = '';
        emit('cancel');
    }
}
</script>

<template>
    <UModal
        :open="factor !== null"
        title="Enter your password"
        description="To add a sign-in method, enter the password you sign in with."
        @update:open="close"
    >
        <template #body>
            <form id="password-to-add" @submit.prevent="submit">
                <Field label="Password">
                    <UInput
                        v-model="password"
                        type="password"
                        autocomplete="current-password"
                        autofocus
                        class="w-full"
                    />
                </Field>
            </form>
        </template>
        <template #footer>
            <UButton
                type="button"
                color="neutral"
                variant="outline"
                @click="close(false)"
            >
                Cancel
            </UButton>
            <UButton type="submit" form="password-to-add">Continue</UButton>
        </template>
    </UModal>
</template>
