<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { RequestCard } from '~/types/api';

/** A waiting request's answer: approved until the end of a day or for good, or declined. */
const { request } = defineProps<{ request: RequestCard }>();
const emit = defineEmits<{ decided: [] }>();

const { tell } = useChanges();
const form = useForm({ until: null as string | null }, { navigate: go });
const date = ref('');
const field = `until-${request.id}`;
const url = `/api${appPath(request.appId)}/requests/${request.id}`;

/** Why the request couldn't be decided, beyond its end date: decided meanwhile, or the admin's own. */
const refusal = computed(
    () => form.errors.id ?? form.errors.approver ?? form.error,
);

async function approve() {
    form.until = endOfDay(date.value);
    await decided(await form.post(`${url}/approve`));
}

async function decline() {
    form.until = null;
    await decided(await form.post(`${url}/decline`));
}

async function decided(answer: Awaited<ReturnType<typeof form.post>>) {
    if (answer.ok) {
        tell(answer);
        emit('decided');
    }
}
</script>

<template>
    <form class="flex flex-wrap items-end gap-2" @submit.prevent="approve">
        <UntilField :id="field" v-model="date" :error="form.errors.until" />
        <div class="ml-auto flex gap-2">
            <UButton
                color="neutral"
                variant="outline"
                :disabled="form.processing"
                @click="decline"
            >
                Decline
            </UButton>
            <UButton type="submit" :disabled="form.processing">Approve</UButton>
        </div>
        <InputError
            v-if="form.errors.until"
            :id="`${field}-error`"
            :message="form.errors.until"
            class="basis-full"
        />
        <InputError v-if="refusal" :message="refusal" class="basis-full" />
    </form>
</template>
