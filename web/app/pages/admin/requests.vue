<script setup lang="ts">
import type { RequestState, RequestsPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Access requests' });

/**
 * Access requests in the console: a chip per state, a card per request with
 * the person's reason, the app's minimum level and their sign-in methods,
 * and for one waiting an optional end date, Decline and Approve, as far as
 * the admin's roles reach. Below, the access that ends in the next 30 days,
 * each with Extend.
 */
const { data: page, refused, reload } = await useConsolePage<RequestsPage>();

const STATES: { state: RequestState; label: string; none: string }[] = [
    { state: 'waiting', label: 'Waiting', none: 'No requests are waiting.' },
    {
        state: 'approved',
        label: 'Approved',
        none: 'No approved requests give access now.',
    },
    { state: 'declined', label: 'Declined', none: 'No declined requests.' },
    {
        state: 'ended',
        label: 'Ended',
        none: 'No approved access has ended yet.',
    },
];

const current = computed(
    () => STATES.find((item) => item.state === page.value?.state) ?? STATES[0]!,
);
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Access requests">
            People ask from the no-access page or their apps page. Approving
            gives access to that one app, for as long as you choose.
        </ConsoleHeading>

        <LinkChips aria-label="Filter requests">
            <LinkChip
                v-for="item in STATES"
                :key="item.state"
                :to="{
                    query:
                        item.state === 'waiting' ? {} : { state: item.state },
                }"
                :current="page.state === item.state"
                :count="page.counts[item.state]"
            >
                {{ item.label }}
            </LinkChip>
        </LinkChips>

        <p
            v-if="page.requests.length === 0"
            class="max-w-[760px] rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
        >
            {{ current.none }}
        </p>
        <ul v-else class="flex max-w-[760px] flex-col gap-3">
            <li v-for="request in page.requests" :key="request.id">
                <RequestCard
                    :request="request"
                    :state="page.state"
                    :tag="current.label"
                    @decided="reload"
                />
            </li>
        </ul>

        <RequestEndingSoon :ending="page.ending" @extended="reload" />
    </template>
</template>
