<script setup lang="ts">
import type { ActivityRow } from '~/types/api';

/**
 * Keyring's security log for this person (Keyring::activity()), newest
 * first, or, given a person's name, for that person, as an admin reads it.
 */
const { activity, person } = defineProps<{
    activity: ActivityRow[];
    person?: string;
}>();

const rows = computed(() =>
    activity.map((event) => ({
        event,
        ...describe(event, person ? THEIRS : YOURS),
        where: where(event),
    })),
);

function where(event: ActivityRow): string | null {
    if (namesDevice(event.type)) {
        return event.ip && `From ${event.ip}`;
    }

    return [event.device, event.ip].filter(Boolean).join(' · ') || null;
}
</script>

<template>
    <InsetCard aria-labelledby="recent-activity">
        <InsetCardHeader>
            <div>
                <InsetCardTitle id="recent-activity">{{
                    person ? 'Security log' : 'Recent activity'
                }}</InsetCardTitle>
                <InsetCardDescription>
                    Sign ins, security changes and anything that was refused on
                    {{ person ? `${person}’s` : 'your' }} account. Entries are
                    kept for 180 days.
                </InsetCardDescription>
            </div>
        </InsetCardHeader>

        <InsetCardList>
            <li
                v-for="{ event, title, detail, where: from } in rows"
                :key="event.id"
                class="flex gap-3 px-4 py-3"
            >
                <UIcon
                    :name="activityIcon(event.type)"
                    class="mt-0.5 size-4 shrink-0"
                    :class="
                        event.severity === 'warning' ||
                        event.severity === 'critical'
                            ? 'text-ink'
                            : 'text-muted-ink'
                    "
                    aria-hidden="true"
                />
                <div class="min-w-0 flex-1 space-y-0.5">
                    <p
                        class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium"
                    >
                        {{ title }}
                        <UBadge
                            v-if="severities[event.severity]"
                            color="neutral"
                            variant="outline"
                        >
                            {{ severities[event.severity] }}
                        </UBadge>
                    </p>
                    <p v-if="detail" class="text-sm text-muted-ink">
                        {{ detail }}
                    </p>
                    <p class="text-xs text-muted-ink">
                        <template v-if="from">{{ from }} · </template>
                        <time
                            :datetime="event.at"
                            :title="fullDate(event.at)"
                            >{{ ago(event.at) }}</time
                        >
                    </p>
                </div>
            </li>
            <li
                v-if="activity.length === 0"
                class="px-4 py-3 text-sm text-muted-ink"
            >
                Nothing yet.
            </li>
        </InsetCardList>
    </InsetCard>
</template>
