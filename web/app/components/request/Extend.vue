<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { EndingAccess } from '~/types/api';

/** A new last day for someone's own access to an app, or their membership of a group. */
const { row } = defineProps<{ row: EndingAccess }>();
const emit = defineEmits<{ extended: [] }>();

const { tell } = useChanges();
const open = ref(false);
const date = ref('');
const form = useForm({ until: null as string | null }, { navigate: go });

const what = computed(() =>
    row.group
        ? `${row.person}’s membership of ${row.group}`
        : `${row.person}’s access to ${row.app}`,
);

const url = computed(() =>
    row.groupId !== null
        ? `/api/admin/groups/${row.groupId}/members/${encodeURIComponent(row.personId)}/until`
        : `/api${appPath(row.appId ?? '')}/people/${encodeURIComponent(row.personId)}/until`,
);

async function extend() {
    form.until = endOfDay(date.value);
    const answer = await form.patch(url.value);

    if (answer.ok) {
        open.value = false;
        tell(answer);
        emit('extended');
    }
}
</script>

<template>
    <UModal
        v-model:open="open"
        :title="`Extend ${what}?`"
        :description="`It ends ${dateTime(row.until)} now. Choose the last day it lasts.`"
    >
        <UButton color="neutral" variant="outline" size="sm">Extend</UButton>
        <template #body>
            <form class="flex flex-col gap-5" @submit.prevent="extend">
                <div class="grid gap-2">
                    <label
                        for="extend-until"
                        class="text-[13px] font-medium text-ink/80"
                    >
                        Until
                    </label>
                    <UInput
                        id="extend-until"
                        v-model="date"
                        name="until"
                        type="date"
                        required
                        :min="today()"
                        :aria-invalid="form.errors.until ? true : undefined"
                        :aria-describedby="
                            form.errors.until ? 'extend-until-error' : undefined
                        "
                    />
                    <InputError
                        v-if="form.errors.until"
                        id="extend-until-error"
                        :message="form.errors.until"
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
                        Extend
                    </UButton>
                </div>
            </form>
        </template>
    </UModal>
</template>
