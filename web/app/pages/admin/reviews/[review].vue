<script setup lang="ts">
import type { ReviewItem, ReviewPage } from '~/types/api';

definePageMeta({ layout: 'admin' });

/**
 * One access review: what it's of, who started it and its deadline, then
 * each person with their last sign in and what was decided. A reviewer
 * keeps or removes each until the deadline; after it the unanswered are
 * kept, and "Review again" starts a new review of the same group or app.
 * An app's review lists the groups it's assigned to, each leading to that
 * group's newest review.
 */
const { data: page, refused, reload } = await useConsolePage<ReviewPage>();

useHead({
    title: () =>
        page.value ? `Review of ${page.value.review.name}` : 'Review',
});

/** What was decided, by whom and when; null while it waits. */
function decided(item: ReviewItem): string | null {
    if (item.decision === null) {
        return null;
    }

    if (item.decidedAt === null) {
        return 'Kept: no answer by the deadline';
    }

    const by = item.decidedBy === null ? '' : ` by ${item.decidedBy}`;

    return `${item.decision === 'keep' ? 'Kept' : 'Removed'}${by}, ${dateTime(item.decidedAt)}`;
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <nav aria-label="Breadcrumb" class="text-[13.5px] text-muted-ink">
            <ULink
                raw
                to="/admin/reviews"
                class="text-soft underline underline-offset-3"
                >Reviews</ULink
            >
            <span aria-hidden="true"> / </span>{{ page.review.name }}
        </nav>

        <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="flex flex-col gap-1">
                <h1 class="text-[34px] leading-[1.08]">
                    Review of {{ page.review.name }}
                </h1>
                <div
                    class="flex flex-wrap items-center gap-2 text-sm text-muted-ink"
                >
                    <ULink
                        raw
                        :to="
                            page.review.kind === 'group'
                                ? `/admin/groups/${page.review.scopeId}`
                                : appPath(String(page.review.scopeId))
                        "
                        class="text-soft underline underline-offset-3"
                        >{{
                            page.review.kind === 'group'
                                ? 'Its members'
                                : 'The people given it'
                        }}</ULink
                    >
                    <span
                        >started {{ dateTime(page.review.startedAt)
                        }}{{
                            page.review.startedBy
                                ? ` by ${page.review.startedBy}`
                                : ''
                        }}</span
                    >
                    <UBadge
                        v-if="page.review.ended"
                        color="neutral"
                        variant="outline"
                        >Ended {{ dateTime(page.review.deadline) }}</UBadge
                    >
                    <UBadge v-else
                        >Open until {{ dateTime(page.review.deadline) }}</UBadge
                    >
                </div>
            </div>
            <ReviewStart
                v-if="page.canStart"
                :of="page.review"
                :name="page.review.name"
                label="Review again…"
            />
        </div>

        <p v-if="page.review.ended" class="text-[13.5px] text-soft">
            Its deadline has passed: whoever wasn’t answered keeps their access.
        </p>

        <ConsolePanel v-if="page.review.kind === 'app'" title="Its groups">
            <p class="text-[13.5px] text-soft">
                A group’s members are reviewed in a review of the group.
            </p>
            <ul
                v-if="page.groups.length > 0"
                class="flex flex-col gap-1.5 text-[13.5px] text-soft"
            >
                <li v-for="group in page.groups" :key="group.id">
                    <ULink
                        raw
                        :to="
                            group.reviewId === null
                                ? `/admin/groups/${group.id}`
                                : `/admin/reviews/${group.reviewId}`
                        "
                        class="rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >{{ group.name }}</ULink
                    >
                    {{ ' ' }}
                    <span class="text-muted-ink">{{
                        group.reviewId === null
                            ? 'not reviewed yet'
                            : 'its newest review'
                    }}</span>
                </li>
            </ul>
        </ConsolePanel>

        <p v-if="page.items.length === 0" class="text-[13.5px] text-soft">
            Nobody had access through it when the review started.
        </p>
        <DataTable v-else label="People to review">
            <thead>
                <tr>
                    <th>Person</th>
                    <th>Last sign-in</th>
                    <th>Decision</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="item in page.items" :key="item.id">
                    <td>
                        <ULink
                            raw
                            :to="`/admin/people/${encodeURIComponent(item.personId)}`"
                            class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >
                            {{ item.person }}
                        </ULink>
                        <div
                            v-if="item.email"
                            class="text-[12.5px] text-muted-ink"
                        >
                            {{ item.email }}
                        </div>
                    </td>
                    <td class="text-muted-ink">
                        {{
                            item.lastSignInAt === null
                                ? 'Never'
                                : dateTime(item.lastSignInAt)
                        }}
                        <template
                            v-if="
                                page.review.kind === 'group' &&
                                item.lastSignInApp
                            "
                        >
                            at {{ item.lastSignInApp }}</template
                        >
                    </td>
                    <td class="whitespace-nowrap">
                        <ReviewDecide
                            v-if="item.canDecide"
                            :item="item"
                            :url="`${reviewsUrl(page.review)}/${page.review.id}/items/${item.id}`"
                            :name="page.review.name"
                            @decided="reload"
                        />
                        <span v-else class="text-muted-ink">{{
                            decided(item) ?? 'Waiting'
                        }}</span>
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </template>
</template>
