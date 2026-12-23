<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ReviewItem } from '~/types/api';

/**
 * One person's decision in a review: kept at once, or removed after a
 * dialog that says what they lose and asks why, which the audit log keeps.
 */
const { item, url, name } = defineProps<{
    item: ReviewItem;
    url: string;
    /** The group's or app's. */
    name: string;
}>();
const emit = defineEmits<{ decided: [] }>();

const { change, tell } = useChanges();
const open = ref(false);
const keeping = ref(false);
const form = useForm({ decision: 'remove', reason: '' }, { navigate: go });

async function keep() {
    keeping.value = true;
    const answer = await change('POST', url, { decision: 'keep' });
    keeping.value = false;

    if (answer.ok) {
        emit('decided');
    }
}

async function remove() {
    const answer = await form.post(url);

    if (answer.ok) {
        open.value = false;
        tell(answer);
        emit('decided');
    }
}
</script>

<template>
    <span class="inline-flex items-center gap-2">
        <UButton
            color="neutral"
            variant="outline"
            size="sm"
            :disabled="keeping"
            @click="keep"
        >
            Keep<span class="sr-only"> {{ item.person }}</span>
        </UButton>
        <UModal
            v-model:open="open"
            :title="`Remove ${item.person} from ${name}?`"
            description="They lose it at once, and are signed out of each app it gave them that they can’t use another way."
        >
            <UButton color="neutral" variant="outline" size="sm">
                Remove…<span class="sr-only"> {{ item.person }}</span>
            </UButton>
            <template #body>
                <form class="flex flex-col gap-4" @submit.prevent="remove">
                    <Field
                        label="Reason"
                        description="Kept in the audit log."
                        :error="form.errors.reason ?? form.errors.item"
                        announce
                    >
                        <UInput
                            :id="`reason-${item.id}`"
                            autofocus
                            v-model="form.reason"
                            name="reason"
                            required
                            maxlength="500"
                            autocomplete="off"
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
                        <UButton
                            type="submit"
                            color="neutral"
                            variant="outline"
                            :disabled="form.processing"
                        >
                            Remove from {{ name }}
                        </UButton>
                    </div>
                </form>
            </template>
        </UModal>
    </span>
</template>
