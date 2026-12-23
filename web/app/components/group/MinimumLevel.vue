<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ConsoleGroup } from '~/types/api';

/**
 * The level the group's members sign in to every app at; "Apply now",
 * offered while it has one of its own, signs them out of each, so they
 * meet it at once.
 */
const { group, levels } = defineProps<{
    group: ConsoleGroup;
    /** The levels the provider declares, weakest first. */
    levels: string[];
}>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const form = useForm(
    { min_acr: group.minAcr ?? '', apply_now: false },
    { navigate: go },
);

async function save() {
    if (form.min_acr === '') {
        form.apply_now = false;
    }

    const answer = await form.patch(`/api/admin/groups/${group.id}/minimum`);

    if (answer.ok) {
        form.apply_now = false;
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <form
        :aria-label="`Minimum level for ${group.displayName}`"
        class="flex flex-col gap-4"
        @submit.prevent="save"
    >
        <div class="grid gap-2">
            <FieldLabel for="min_acr">Minimum level</FieldLabel>
            <NativeSelect
                id="min_acr"
                v-model="form.min_acr"
                name="min_acr"
                :aria-invalid="form.errors.min_acr ? true : undefined"
                :aria-describedby="
                    form.errors.min_acr ? 'min_acr-error' : undefined
                "
            >
                <option value="">None of its own</option>
                <option v-for="level in levels" :key="level" :value="level">
                    {{ level }}
                </option>
            </NativeSelect>
            <InputError
                v-if="form.errors.min_acr"
                id="min_acr-error"
                :message="form.errors.min_acr"
            />
        </div>
        <CheckboxField
            v-if="form.min_acr !== ''"
            v-model="form.apply_now"
            name="apply_now"
            label="Apply now"
        >
            Signs its members out of every app they’re signed in to, so each
            signs in again at this level. Otherwise it applies at their next
            sign-in.
        </CheckboxField>
        <FormError :error="form.error" />
        <UButton type="submit" :disabled="form.processing" class="self-start">
            Save
        </UButton>
    </form>
</template>
