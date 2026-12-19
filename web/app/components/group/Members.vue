<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { GroupMember, GroupPage } from '~/types/api';

/**
 * The group's members, each with when their membership ends. An access
 * admin over the group adds someone by the address they sign in with,
 * until the end of a day or for good, and removes a member after a dialog
 * that says what they lose.
 */
const { page } = defineProps<{ page: GroupPage }>();
const emit = defineEmits<{ changed: [] }>();

const { change, tell } = useChanges();
const form = useForm(
    { email: '', until: null as string | null },
    { navigate: go },
);
const until = ref('');
const removing = ref<string | null>(null);
const sending = ref(false);

const url = computed(() => `/api/admin/groups/${page.group.id}/members`);

async function add() {
    form.until = endOfDay(until.value);
    const answer = await form.post(url.value);

    if (answer.ok) {
        form.reset();
        until.value = '';
        tell(answer);
        emit('changed');
    }
}

async function remove(member: GroupMember) {
    sending.value = true;
    const answer = await change(
        'DELETE',
        `${url.value}/${encodeURIComponent(member.id)}`,
    );
    sending.value = false;

    if (answer.ok) {
        removing.value = null;
        emit('changed');
    }
}
</script>

<template>
    <div class="flex flex-col gap-3">
        <h2 class="text-xl">Members</h2>
        <form
            v-if="page.canManageMembers"
            :aria-label="`Add someone to ${page.group.displayName}`"
            class="flex flex-wrap items-end gap-3"
            @submit.prevent="add"
        >
            <div class="grid gap-1.5">
                <label
                    for="member-email"
                    class="text-[13px] leading-none font-medium text-ink/80"
                >
                    Email
                </label>
                <UInput
                    id="member-email"
                    v-model="form.email"
                    name="email"
                    type="email"
                    required
                    autocomplete="off"
                    class="w-72 max-w-full"
                    :aria-invalid="form.errors.email ? true : undefined"
                    :aria-describedby="
                        form.errors.email ? 'member-email-error' : undefined
                    "
                />
            </div>
            <UntilField
                id="member-until"
                v-model="until"
                :error="form.errors.until"
            />
            <UButton type="submit" :disabled="form.processing">
                Add to {{ page.group.displayName }}
            </UButton>
            <InputError
                v-if="form.errors.email"
                id="member-email-error"
                :message="form.errors.email"
                class="basis-full"
            />
            <InputError
                v-if="form.errors.until"
                id="member-until-error"
                :message="form.errors.until"
                class="basis-full"
            />
        </form>
        <p v-if="page.members.length === 0" class="text-[13.5px] text-soft">
            Nobody is in {{ page.group.displayName }}.
        </p>
        <DataTable v-else label="Members">
            <thead>
                <tr>
                    <th>Person</th>
                    <th>Membership</th>
                    <th v-if="page.canManageMembers">
                        <span class="sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="member in page.members" :key="member.id">
                    <td>
                        <ULink
                            raw
                            :to="`/admin/people/${encodeURIComponent(member.id)}`"
                            class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >
                            {{ member.name }}
                        </ULink>
                        <div
                            v-if="member.email"
                            class="text-[12.5px] text-muted-ink"
                        >
                            {{ member.email }}
                        </div>
                    </td>
                    <td>
                        <span class="text-muted-ink">{{
                            lasts(member.until)
                        }}</span>
                    </td>
                    <td v-if="page.canManageMembers" class="text-right">
                        <UModal
                            v-if="member.canRemove"
                            :open="removing === member.id"
                            :title="`Remove ${member.name} from ${page.group.displayName}?`"
                            :description="`They lose the apps ${page.group.displayName} gives them, and are signed out of each one they can’t use another way.`"
                            @update:open="removing = $event ? member.id : null"
                        >
                            <UButton
                                color="neutral"
                                variant="outline"
                                size="sm"
                            >
                                Remove…<span class="sr-only">
                                    {{ member.name }}</span
                                >
                            </UButton>
                            <template #footer>
                                <UButton
                                    color="neutral"
                                    variant="outline"
                                    @click="removing = null"
                                >
                                    Cancel
                                </UButton>
                                <UButton
                                    color="neutral"
                                    variant="outline"
                                    :disabled="sending"
                                    @click="remove(member)"
                                >
                                    Remove from {{ page.group.displayName }}
                                </UButton>
                            </template>
                        </UModal>
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </div>
</template>
