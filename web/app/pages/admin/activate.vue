<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { ActivationPage, AdminContext, AdminRoleTag } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Activate an admin role' });

/**
 * Where the console sends someone who may take an admin role but has none
 * active, and where they take one: one of their roles, for one of the
 * durations offered, with a reason the audit log keeps. The roles show as
 * the console's frame has them, as its header does, each active one with
 * "End now"; the page and the frame are read again after either.
 */
const { data: page, refused, reload } = await useConsolePage<ActivationPage>();
const context = useState<AdminContext | null>('admin-context');
const { tell } = useChanges();

const roles = computed(() => page.value?.roles ?? []);
const anyActive = computed(
    () =>
        context.value?.adminRoles.some((role) => role.activeUntil !== null) ??
        false,
);

const form = useForm(
    {
        // One role alone is chosen already; of several, they pick.
        role: roles.value.length === 1 ? String(roles.value[0]?.id) : '',
        minutes: String(page.value?.preselected ?? ''),
        reason: '',
    },
    { navigate: go },
);

/**
 * The page's own role for the frame's row when that row is active. The
 * frame has no IDs, and two roles can share a name, so it matches by the
 * name and the end together.
 */
function active(tag: AdminRoleTag) {
    if (tag.activeUntil === null) {
        return undefined;
    }

    return roles.value.find(
        (role) =>
            role.activeUntil === tag.activeUntil &&
            role.label === roleName(tag),
    );
}

function duration(minutes: number): string {
    return minutes % 60 === 0
        ? plural(minutes / 60, 'hour', 'hours')
        : plural(minutes, 'minute', 'minutes');
}

async function refresh() {
    await reload();
    await loadConsoleContext();
}

async function activate() {
    const answer = await form.post('/api/admin/activate');

    if (answer.ok) {
        form.reset('reason');
        tell(answer);
        await refresh();
    }
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Activate an admin role">
            <template v-if="anyActive">
                The console is open while one of your admin roles is active.
            </template>
            <template v-else>
                None of your admin roles is active. The console opens while one
                is.
            </template>
        </ConsoleHeading>
        <AdminRoleList :roles="context?.adminRoles ?? []">
            <template #end="{ role }">
                <ActivationEnd
                    v-if="active(role)"
                    :role="active(role)!"
                    @ended="refresh"
                />
            </template>
        </AdminRoleList>
        <form
            aria-label="Activate a role"
            class="flex max-w-xl flex-col gap-4"
            @submit.prevent="activate"
        >
            <div class="grid gap-2">
                <FieldLabel for="activate-role">Role</FieldLabel>
                <NativeSelect
                    id="activate-role"
                    v-model="form.role"
                    name="role"
                    required
                    :aria-invalid="form.errors.role ? true : undefined"
                    :aria-describedby="
                        form.errors.role ? 'activate-role-error' : undefined
                    "
                >
                    <option v-if="roles.length !== 1" value="" disabled>
                        Choose a role
                    </option>
                    <option
                        v-for="role in roles"
                        :key="role.id"
                        :value="String(role.id)"
                    >
                        {{ role.label }}
                    </option>
                </NativeSelect>
                <InputError
                    v-if="form.errors.role"
                    id="activate-role-error"
                    :message="form.errors.role"
                />
            </div>
            <div class="grid gap-2">
                <FieldLabel for="activate-minutes">For</FieldLabel>
                <NativeSelect
                    id="activate-minutes"
                    v-model="form.minutes"
                    name="minutes"
                    required
                    :aria-invalid="form.errors.minutes ? true : undefined"
                    :aria-describedby="
                        form.errors.minutes
                            ? 'activate-minutes-error'
                            : undefined
                    "
                >
                    <option
                        v-for="minutes in page.durations"
                        :key="minutes"
                        :value="String(minutes)"
                    >
                        {{ duration(minutes) }}
                    </option>
                </NativeSelect>
                <InputError
                    v-if="form.errors.minutes"
                    id="activate-minutes-error"
                    :message="form.errors.minutes"
                />
            </div>
            <div class="grid gap-2">
                <FieldLabel for="activate-reason">Reason</FieldLabel>
                <UInput
                    id="activate-reason"
                    v-model="form.reason"
                    name="reason"
                    required
                    maxlength="500"
                    autocomplete="off"
                    class="w-full"
                    :aria-invalid="form.errors.reason ? true : undefined"
                    :aria-describedby="
                        form.errors.reason
                            ? 'activate-reason-error activate-reason-help'
                            : 'activate-reason-help'
                    "
                />
                <p id="activate-reason-help" class="text-[13px] text-muted-ink">
                    Kept in the audit log, with when the role ends.
                </p>
                <InputError
                    v-if="form.errors.reason"
                    id="activate-reason-error"
                    :message="form.errors.reason"
                />
            </div>
            <FormError :error="form.error" />
            <UButton
                type="submit"
                :disabled="form.processing"
                class="self-start"
            >
                Activate
            </UButton>
        </form>
    </template>
</template>
