<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { AppPage } from '~/types/api';

/** A group or a person given the app, until the end of a day or for good. */
const { page } = defineProps<{ page: AppPage }>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const group = useForm(
    { group: '', until: null as string | null },
    { navigate: go },
);
const person = useForm(
    { email: '', until: null as string | null },
    { navigate: go },
);
const groupUntil = ref('');
const personUntil = ref('');

async function giveGroup() {
    group.until = endOfDay(groupUntil.value);
    await gave(await group.post(`/api${appPath(page.app.id)}/groups`), () => {
        group.reset();
        groupUntil.value = '';
    });
}

async function givePerson() {
    person.until = endOfDay(personUntil.value);
    await gave(await person.post(`/api${appPath(page.app.id)}/people`), () => {
        person.reset();
        personUntil.value = '';
    });
}

async function gave(
    answer: Awaited<ReturnType<typeof group.post>>,
    reset: () => void,
) {
    if (answer.ok) {
        reset();
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <AppCard title="Give access">
        <div class="flex flex-col gap-5 border-t border-hairline px-5 py-4">
            <form
                aria-label="Give a group access"
                class="flex flex-wrap items-end gap-3"
                @submit.prevent="giveGroup"
            >
                <div class="grid gap-1.5">
                    <label
                        for="give-group"
                        class="text-[13px] font-medium text-ink/80"
                    >
                        Group
                    </label>
                    <NativeSelect
                        id="give-group"
                        v-model="group.group"
                        name="group"
                        required
                        :aria-invalid="group.errors.group ? true : undefined"
                        :aria-describedby="
                            group.errors.group ? 'give-group-error' : undefined
                        "
                    >
                        <option value="" disabled>Choose a group</option>
                        <option
                            v-for="option in page.groups"
                            :key="option.id"
                            :value="String(option.id)"
                        >
                            {{ option.displayName }}
                        </option>
                    </NativeSelect>
                </div>
                <UntilField
                    id="give-group-until"
                    v-model="groupUntil"
                    :error="group.errors.until"
                />
                <UButton type="submit" :disabled="group.processing"
                    >Give access</UButton
                >
                <InputError
                    v-if="group.errors.group"
                    id="give-group-error"
                    :message="group.errors.group"
                    class="basis-full"
                />
                <InputError
                    v-if="group.errors.until"
                    id="give-group-until-error"
                    :message="group.errors.until"
                    class="basis-full"
                />
            </form>
            <form
                aria-label="Give a person access"
                class="flex flex-wrap items-end gap-3 border-t border-hairline pt-5"
                @submit.prevent="givePerson"
            >
                <div class="grid gap-1.5">
                    <label
                        for="give-email"
                        class="text-[13px] font-medium text-ink/80"
                    >
                        Email
                    </label>
                    <UInput
                        id="give-email"
                        v-model="person.email"
                        name="email"
                        type="email"
                        required
                        autocomplete="off"
                        class="w-64 max-w-full"
                        :aria-invalid="person.errors.email ? true : undefined"
                        :aria-describedby="
                            person.errors.email ? 'give-email-error' : undefined
                        "
                    />
                </div>
                <UntilField
                    id="give-person-until"
                    v-model="personUntil"
                    :error="person.errors.until"
                />
                <UButton type="submit" :disabled="person.processing"
                    >Give access</UButton
                >
                <InputError
                    v-if="person.errors.email"
                    id="give-email-error"
                    :message="person.errors.email"
                    class="basis-full"
                />
                <InputError
                    v-if="person.errors.until"
                    id="give-person-until-error"
                    :message="person.errors.until"
                    class="basis-full"
                />
            </form>
        </div>
    </AppCard>
</template>
