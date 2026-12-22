<script setup lang="ts">
import type { LockedOutPerson, LockoutsPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Lockouts' });

/**
 * Who is refused a way of signing in for too many failures in a row, and
 * since when. An access admin over everything, or an owner, unlocks them
 * after a dialog.
 */
const { data: page, refused, reload } = await useConsolePage<LockoutsPage>();
const { change } = useChanges();
const unlocking = ref<string | null>(null);
const sending = ref(false);

async function unlock(person: LockedOutPerson) {
    sending.value = true;
    const answer = await change(
        'POST',
        `/api/admin/people/${encodeURIComponent(person.id)}/unlock`,
    );
    sending.value = false;

    if (answer.ok) {
        unlocking.value = null;
        await reload();
    }
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Lockouts">
            People refused a way of signing in after too many failures in a row.
            The lock a few failures in a minute or a risk check places lasts a
            while and isn’t listed: a person’s page shows their failures, and
            unlocking them lifts those locks too.
        </ConsoleHeading>

        <p
            v-if="page.people.length === 0"
            class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
        >
            Nobody is locked out.
        </p>
        <DataTable v-else label="Locked out">
            <thead>
                <tr>
                    <th>Person</th>
                    <th>Refused</th>
                    <th><span class="sr-only">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="person in page.people" :key="person.id">
                    <td>
                        <ULink
                            raw
                            :to="`/admin/people/${encodeURIComponent(person.id)}`"
                            class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >
                            {{ person.name }}
                        </ULink>
                        <div class="text-[12.5px] text-muted-ink">
                            {{ person.email }}
                        </div>
                    </td>
                    <td>
                        <ul class="flex flex-col gap-1">
                            <li v-for="lock in person.locks" :key="lock.factor">
                                <b class="font-semibold text-ink">{{
                                    factorTitle(lock.factor)
                                }}</b>
                                {{
                                    lock.everywhere
                                        ? 'from every browser'
                                        : 'from browsers they haven’t used'
                                }}
                                <span
                                    v-if="lock.since"
                                    class="text-muted-ink"
                                    :title="fullDate(lock.since)"
                                >
                                    since {{ dateTime(lock.since) }}</span
                                >
                            </li>
                        </ul>
                    </td>
                    <td class="text-right">
                        <UModal
                            v-if="person.canUnlock"
                            :open="unlocking === person.id"
                            :title="`Unlock ${person.name}?`"
                            description="Each way of signing in they’re refused works again, and whoever has been guessing gets new tries. Make sure it’s them asking."
                            @update:open="unlocking = $event ? person.id : null"
                        >
                            <UButton
                                color="neutral"
                                variant="outline"
                                size="sm"
                            >
                                Unlock…<span class="sr-only">
                                    {{ person.name }}</span
                                >
                            </UButton>
                            <template #footer>
                                <UButton
                                    color="neutral"
                                    variant="outline"
                                    @click="unlocking = null"
                                >
                                    Cancel
                                </UButton>
                                <UButton
                                    :disabled="sending"
                                    @click="unlock(person)"
                                >
                                    Unlock {{ person.name }}
                                </UButton>
                            </template>
                        </UModal>
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </template>
</template>
