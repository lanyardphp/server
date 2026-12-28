<script setup lang="ts">
import type { AdminRoleRow, RolesPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Admin roles' });

/**
 * Who may take which admin role over what, an owner's page: each role
 * with its end while it's active, or held standing until it's revoked. An
 * owner grants one here, ends someone's activation early and revokes a
 * role, each after a dialog that says what it does; never their own.
 */
const { data: page, refused, reload } = await useConsolePage<RolesPage>();
const { change } = useChanges();

const ending = ref<number | null>(null);
const revoking = ref<number | null>(null);
const sending = ref(false);

async function send(method: 'POST' | 'DELETE', url: string) {
    sending.value = true;
    const answer = await change(method, url);
    sending.value = false;

    if (answer.ok) {
        ending.value = null;
        revoking.value = null;
        await reload();
    }
}

const end = (role: AdminRoleRow) =>
    send('POST', `/api/admin/roles/${role.id}/end`);
const revoke = (role: AdminRoleRow) =>
    send('DELETE', `/api/admin/roles/${role.id}`);
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Admin roles">
            <template v-if="page.standing">
                Who holds an admin role, and over what: each holds theirs until
                it’s revoked.
            </template>
            <template v-else>
                Who may take an admin role, and over what. Nobody holds one all
                the time: each takes theirs for a while, with a reason.
            </template>
            Or from the terminal:
            <InlineCode>php artisan lanyard:admin</InlineCode>
        </ConsoleHeading>

        <RoleGrant :page="page" @changed="reload" />

        <DataTable label="Admin roles">
            <thead>
                <tr>
                    <th>Person</th>
                    <th>Role</th>
                    <th>Over</th>
                    <th>Active</th>
                    <th><span class="sr-only">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="role in page.roles" :key="role.id">
                    <td>
                        <ULink
                            raw
                            :to="`/admin/people/${encodeURIComponent(role.personId)}`"
                            class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >
                            {{ role.person }}
                        </ULink>
                        <div
                            v-if="role.email"
                            class="text-[12.5px] text-muted-ink"
                        >
                            {{ role.email }}
                        </div>
                    </td>
                    <td>{{ role.role }}</td>
                    <td>{{ role.scope ?? 'Everything' }}</td>
                    <td class="whitespace-nowrap">
                        <UBadge
                            v-if="!role.active"
                            color="neutral"
                            variant="outline"
                        >
                            Not active
                        </UBadge>
                        <UBadge v-else-if="role.activeUntil === null"
                            >Active</UBadge
                        >
                        <UBadge v-else
                            >Active until {{ until(role.activeUntil) }}</UBadge
                        >
                    </td>
                    <td class="text-right whitespace-nowrap">
                        <span
                            v-if="role.canChange"
                            class="inline-flex items-center gap-2"
                        >
                            <UModal
                                v-if="role.activeUntil !== null"
                                :open="ending === role.id"
                                :title="`End ${roleName(role)} for ${role.person}?`"
                                description="What it lets them do in the console stops now. They may take it again, with a reason."
                                @update:open="ending = $event ? role.id : null"
                            >
                                <UButton
                                    color="neutral"
                                    variant="outline"
                                    size="sm"
                                >
                                    End now…<span class="sr-only">{{
                                        ` ${role.person}’s ${roleName(role)}`
                                    }}</span>
                                </UButton>
                                <template #footer>
                                    <UButton
                                        color="neutral"
                                        variant="outline"
                                        @click="ending = null"
                                    >
                                        Cancel
                                    </UButton>
                                    <UButton
                                        color="neutral"
                                        variant="outline"
                                        :disabled="sending"
                                        @click="end(role)"
                                    >
                                        End {{ roleName(role) }}
                                    </UButton>
                                </template>
                            </UModal>
                            <UModal
                                :open="revoking === role.id"
                                :title="`Revoke ${roleName(role)} from ${role.person}?`"
                                :description="
                                    page.standing
                                        ? 'What it lets them do in the console stops now. Only a new grant gives it back.'
                                        : 'They may no longer take it, and it ends now if it’s active. Only a new grant gives it back.'
                                "
                                @update:open="
                                    revoking = $event ? role.id : null
                                "
                            >
                                <UButton
                                    color="neutral"
                                    variant="outline"
                                    size="sm"
                                >
                                    Revoke…<span class="sr-only">{{
                                        ` ${role.person}’s ${roleName(role)}`
                                    }}</span>
                                </UButton>
                                <template #footer>
                                    <UButton
                                        color="neutral"
                                        variant="outline"
                                        @click="revoking = null"
                                    >
                                        Cancel
                                    </UButton>
                                    <UButton
                                        color="neutral"
                                        variant="outline"
                                        :disabled="sending"
                                        @click="revoke(role)"
                                    >
                                        Revoke role
                                    </UButton>
                                </template>
                            </UModal>
                        </span>
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </template>
</template>
