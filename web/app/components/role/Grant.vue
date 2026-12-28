<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { RolesPage } from '~/types/api';

/**
 * Letting someone take an admin role: who, by the address they sign in
 * with, the role, and what it covers. An owner covers everything, an app
 * admin every app or one, an access admin everything or one group or app;
 * a choice the role can't cover goes back to everything. Whatever it's
 * over, a role reads all of the console but who may take an admin role,
 * which the form says.
 */
const { page } = defineProps<{ page: RolesPage }>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const form = useForm(
    { person: '', role: '', scope: 'everything' },
    { navigate: go },
);

const groups = computed(() =>
    form.role === 'access-admin' ? page.groups : [],
);
const apps = computed(() =>
    ['access-admin', 'app-admin'].includes(form.role) ? page.apps : [],
);

watch(
    () => form.role,
    () => {
        const offered = [
            ...groups.value.map((group) => `group:${group.name}`),
            ...apps.value.map((app) => `app:${app.id}`),
        ];

        if (!offered.includes(form.scope)) {
            form.scope = 'everything';
        }
    },
);

async function grant() {
    const answer = await form.post('/api/admin/roles');

    if (answer.ok) {
        form.reset();
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <ConsolePanel title="Grant a role">
        <form
            aria-label="Grant a role"
            class="flex flex-wrap items-end gap-3"
            @submit.prevent="grant"
        >
            <div class="grid gap-1.5">
                <FieldLabel for="grant-person">Email</FieldLabel>
                <UInput
                    id="grant-person"
                    v-model="form.person"
                    name="person"
                    type="email"
                    required
                    autocomplete="off"
                    class="w-72 max-w-full"
                    :aria-invalid="form.errors.person ? true : undefined"
                    :aria-describedby="
                        form.errors.person ? 'grant-person-error' : undefined
                    "
                />
            </div>
            <div class="grid gap-1.5">
                <FieldLabel for="grant-role">Role</FieldLabel>
                <NativeSelect
                    id="grant-role"
                    v-model="form.role"
                    name="role"
                    required
                    :aria-invalid="form.errors.role ? true : undefined"
                    :aria-describedby="
                        form.errors.role ? 'grant-role-error' : undefined
                    "
                >
                    <option value="" disabled>Choose a role</option>
                    <option value="access-admin">Access admin</option>
                    <option value="app-admin">App admin</option>
                    <option value="owner">Owner</option>
                </NativeSelect>
            </div>
            <div class="grid gap-1.5">
                <FieldLabel for="grant-scope">Over</FieldLabel>
                <NativeSelect
                    id="grant-scope"
                    v-model="form.scope"
                    name="scope"
                    required
                    :aria-invalid="form.errors.scope ? true : undefined"
                    :aria-describedby="
                        form.errors.scope ? 'grant-scope-error' : undefined
                    "
                >
                    <option value="everything">Everything</option>
                    <optgroup v-if="groups.length > 0" label="Groups">
                        <option
                            v-for="group in groups"
                            :key="group.name"
                            :value="`group:${group.name}`"
                        >
                            {{ group.displayName }}
                        </option>
                    </optgroup>
                    <optgroup v-if="apps.length > 0" label="Apps">
                        <option
                            v-for="app in apps"
                            :key="app.id"
                            :value="`app:${app.id}`"
                        >
                            {{ app.name }}
                        </option>
                    </optgroup>
                </NativeSelect>
            </div>
            <UButton type="submit" :disabled="form.processing">
                Grant role
            </UButton>
            <InputError
                v-if="form.errors.person"
                id="grant-person-error"
                :message="form.errors.person"
                class="basis-full"
            />
            <InputError
                v-if="form.errors.role"
                id="grant-role-error"
                :message="form.errors.role"
                class="basis-full"
            />
            <InputError
                v-if="form.errors.scope"
                id="grant-scope-error"
                :message="form.errors.scope"
                class="basis-full"
            />
            <FormError :error="form.error" class="basis-full" />
        </form>
        <p v-if="page.standing" class="text-[13px] text-muted-ink">
            They hold it at once, until it’s revoked.
        </p>
        <p v-else class="text-[13px] text-muted-ink">
            They take it on the activation page, for a while and with a reason,
            as you do.
        </p>
        <p class="text-[13px] text-muted-ink">
            Whatever it’s over, a role reads all of the console but who may take
            an admin role: everyone’s page, with their sessions and security
            log, the reports and Activity.
        </p>
    </ConsolePanel>
</template>
