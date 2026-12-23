<script setup lang="ts">
import type { ReviewsPage } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Reviews' });

/** Every access review, newest first: what it's of, who started it, its deadline and how many still wait. */
const { data: page, refused } = await useConsolePage<ReviewsPage>();
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <ConsoleHeading title="Reviews">
            One-off reviews of who has access: a group's members, or the people
            an app is given to, each kept or removed. Start one from a group's
            page or an app's Access tab.
        </ConsoleHeading>

        <p v-if="page.reviews.length === 0" class="text-[13.5px] text-soft">
            Nothing has been reviewed yet.
        </p>
        <DataTable v-else label="Reviews">
            <thead>
                <tr>
                    <th>Review of</th>
                    <th>Started</th>
                    <th>Deadline</th>
                    <th>Waiting</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="review in page.reviews" :key="review.id">
                    <td>
                        <ULink
                            raw
                            :to="`/admin/reviews/${review.id}`"
                            class="block rounded-sm font-semibold text-ink underline-offset-3 hover:underline"
                        >
                            {{ review.name }}
                        </ULink>
                        <div class="text-[12.5px] text-muted-ink">
                            {{ review.kind === 'group' ? 'Group' : 'App' }}
                        </div>
                    </td>
                    <td>
                        {{ dateTime(review.startedAt) }}
                        <div
                            v-if="review.startedBy"
                            class="text-[12.5px] text-muted-ink"
                        >
                            by {{ review.startedBy }}
                        </div>
                    </td>
                    <td class="whitespace-nowrap">
                        <UBadge
                            v-if="review.ended"
                            color="neutral"
                            variant="outline"
                        >
                            Ended {{ dateTime(review.deadline) }}
                        </UBadge>
                        <template v-else>{{
                            dateTime(review.deadline)
                        }}</template>
                    </td>
                    <td>
                        {{
                            review.ended
                                ? 'None: the rest are kept'
                                : `${review.waiting} of ${review.people}`
                        }}
                    </td>
                </tr>
            </tbody>
        </DataTable>
    </template>
</template>
