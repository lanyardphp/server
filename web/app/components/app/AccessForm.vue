<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { AppDetail } from '~/types/api';

/** Who may use the app, and whether others may ask for access: an access admin's. */
const { app } = defineProps<{ app: AppDetail }>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const form = useForm(
    {
        access: app.everyone ? 'everyone' : 'assigned',
        requestable: app.requestable,
    },
    { navigate: go },
);

const CHOICES = [
    {
        value: 'everyone',
        label: 'Everyone',
        hint: 'Anyone who can sign in here.',
    },
    {
        value: 'assigned',
        label: 'Only those given access',
        hint: 'The groups and people assigned to it.',
    },
];

async function save() {
    const answer = await form.patch(`/api${appPath(app.id)}/access`);

    if (answer.ok) {
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <AppCard title="Who may use it">
        <form
            class="flex flex-col gap-5 border-t border-hairline px-5 py-4"
            @submit.prevent="save"
        >
            <fieldset
                class="grid gap-3"
                :aria-describedby="
                    form.errors.access ? 'access-error' : undefined
                "
            >
                <legend class="mb-1 text-[13px] font-medium text-ink/80">
                    Who may use {{ app.name }}
                </legend>
                <label
                    v-for="choice in CHOICES"
                    :key="choice.value"
                    class="flex items-start gap-3 text-sm"
                >
                    <input
                        v-model="form.access"
                        type="radio"
                        name="access"
                        :value="choice.value"
                        class="mt-0.5 size-4 accent-ink"
                    />
                    <span class="grid gap-1">
                        <span class="font-medium text-ink">{{
                            choice.label
                        }}</span>
                        <span class="text-[13px] text-muted-ink">{{
                            choice.hint
                        }}</span>
                    </span>
                </label>
                <InputError
                    v-if="form.errors.access"
                    id="access-error"
                    :message="form.errors.access"
                />
            </fieldset>
            <CheckboxField
                v-model="form.requestable"
                name="requestable"
                label="Others may ask for access"
            >
                Someone it doesn't admit can ask from its no-access page; an
                access admin decides.
            </CheckboxField>
            <FormError :error="form.error" />
            <UButton
                type="submit"
                :disabled="form.processing"
                class="self-start"
            >
                Save
            </UButton>
        </form>
    </AppCard>
</template>
