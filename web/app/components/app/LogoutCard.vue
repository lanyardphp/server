<script setup lang="ts">
import type { AppPage } from '~/types/api';

/** How the app hears that someone signed out, and the logout tokens sent to it lately. */
const { page } = defineProps<{ page: AppPage }>();

const lines = computed(() =>
    page.deliveries.map((delivery) => ({
        at: until(delivery.at),
        key: delivery.delivered ? 'sent' : 'failed',
        text: delivery.delivered
            ? 'logout token received'
            : 'logout token not received',
        tone: delivery.delivered ? ('ok' as const) : ('quiet' as const),
    })),
);
</script>

<template>
    <AppCard title="Logout and signals">
        <template v-if="page.app.signals" #aside>
            <UBadge v-if="page.app.signals === 'Stream on'">{{
                page.app.signals
            }}</UBadge>
            <UBadge v-else color="neutral" variant="outline">{{
                page.app.signals
            }}</UBadge>
        </template>
        <dl>
            <AppRow term="Back-channel logout">
                <span
                    v-if="page.app.backchannelLogoutUri"
                    class="font-mono text-[12.5px] wrap-anywhere"
                    >{{ page.app.backchannelLogoutUri }}</span
                >
                <template v-else>None</template>
            </AppRow>
            <AppRow term="Stream">
                <template v-if="page.stream">
                    {{ page.stream.status }},
                    {{
                        page.stream.delivery === 'Push'
                            ? 'pushed to '
                            : 'polled'
                    }}
                    <span
                        v-if="page.stream.endpointUrl"
                        class="font-mono text-[12.5px] wrap-anywhere"
                        >{{ page.stream.endpointUrl }}</span
                    >
                </template>
                <template v-else>None</template>
            </AppRow>
            <AppRow v-if="page.stream" term="Signals sent">
                <span class="font-mono text-[12.5px]">{{
                    page.stream.events.join(', ')
                }}</span>
            </AppRow>
        </dl>
        <div v-if="page.deliveries.length > 0" class="px-3.5 pb-3.5">
            <WireStrip
                :label="`Recent logout tokens to ${page.app.name}`"
                :time="until(page.deliveries[0]!.at)"
                :lines="lines"
            />
        </div>
    </AppCard>
</template>
