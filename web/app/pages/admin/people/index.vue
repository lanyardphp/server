<script setup lang="ts">
import type { Invitation, PeoplePage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'People' });

/**
 * Everyone with an account, by name, found by a part of their name or
 * email address; each name leads to the person's page. An access admin
 * over everything, or an owner, invites an address from here, and the
 * link shows once in place of the list.
 */
const { data: page, refused } = await useConsolePage<PeoplePage>();
const invitation = shownOnce(ref<Invitation | null>(null));
const search = ref(page.value?.search ?? '');

watch(
    () => page.value?.search,
    (searched) => {
        search.value = searched ?? '';
    },
);

async function find() {
    await navigateTo({ query: search.value === '' ? {} : { q: search.value } });
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <PersonInvitation
        v-else-if="invitation"
        :invitation="invitation"
        @done="invitation = null"
    />
    <template v-else-if="page">
        <div class="flex flex-wrap items-end justify-between gap-4">
            <ConsoleHeading title="People">
                Everyone with an account here, with their groups and how they
                sign in.
            </ConsoleHeading>
            <PersonInvite
                v-if="page.canInvite"
                @invited="invitation = $event"
            />
        </div>

        <form
            role="search"
            class="flex max-w-[480px] items-end gap-2"
            @submit.prevent="find"
        >
            <div class="grid flex-1 gap-1.5">
                <label
                    for="q"
                    class="text-[13px] leading-none font-medium text-ink/80"
                >
                    Search people
                </label>
                <UInput
                    id="q"
                    v-model="search"
                    name="q"
                    type="search"
                    placeholder="A name or an email address"
                    class="w-full"
                />
            </div>
            <UButton type="submit" color="neutral" variant="outline">
                Search
            </UButton>
        </form>

        <p
            v-if="page.people.length === 0"
            class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
        >
            {{
                page.search
                    ? `Nobody’s name or email address has “${page.search}” in it.`
                    : 'Nobody has an account yet.'
            }}
        </p>
        <DataTable v-else label="People">
            <thead>
                <tr>
                    <th>Person</th>
                    <th>Groups</th>
                    <th>Sign-in methods</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="person in page.people" :key="person.id">
                    <td>
                        <ULink
                            raw
                            :to="`/admin/people/${person.id}`"
                            class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >
                            {{ person.name }}
                        </ULink>
                        <div class="text-[12.5px] text-muted-ink">
                            {{ person.email }}
                        </div>
                    </td>
                    <td>{{ person.groups.join(', ') || 'None' }}</td>
                    <td>
                        {{
                            person.factors.length === 0
                                ? 'Password only'
                                : `Password and ${factorList(person.factors)}`
                        }}
                    </td>
                </tr>
            </tbody>
        </DataTable>

        <p v-if="page.more" class="text-[13.5px] text-soft">
            These are the first 100 by name. Search to find anyone else.
        </p>
    </template>
</template>
