<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue';
import type { WireLine } from '~/components/WireStrip.vue';
import type {
    ActivityKind,
    ActivityPage,
    AuditLine,
    SignalSender,
    StreamStatus,
} from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Activity' });

/**
 * The audit log as it happened, newest first: a chip per kind of row, one
 * line a row in the wire strip, and beside it the signals sent on each
 * app's stream and the senders signals come from. An owner exports every
 * row the chip reads, with a plain form post, so the browser downloads
 * the answer.
 */
const { data: page, refused } = await useConsolePage<ActivityPage>();

const router = useRouter();
const strip = useTemplateRef<ComponentPublicInstance>('strip');
let shownBefore = router.currentRoute.value.query.before;

// "Older →" swaps the rows in place, where the scroll would stay at the
// foot of the strip: the older rows are read from their start, as a page
// of their own.
watch(
    page,
    () => {
        const { before } = router.currentRoute.value.query;

        if (before !== undefined && before !== shownBefore) {
            scrollTo({ top: 0 });
            strip.value?.$el.focus({ preventScroll: true });
        }

        shownBefore = before;
    },
    { flush: 'post' },
);

const KINDS: { kind: ActivityKind; label: string; none: string }[] = [
    { kind: 'all', label: 'All', none: 'Nothing recorded yet.' },
    {
        kind: 'sign-ins',
        label: 'Sign-ins',
        none: 'Nobody signed in to an app yet.',
    },
    { kind: 'access', label: 'Access', none: 'No access changed yet.' },
    { kind: 'logout', label: 'Logout', none: 'No logout tokens sent yet.' },
    { kind: 'signals', label: 'Signals', none: 'No signals or streams yet.' },
    { kind: 'agents', label: 'Agents', none: 'No agent did anything yet.' },
];

const current = computed(
    () => KINDS.find((item) => item.kind === page.value?.kind) ?? KINDS[0]!,
);

/** The chip's own query, which the next page keeps. */
const query = computed(() =>
    page.value?.kind === 'all' ? {} : { kind: page.value?.kind },
);

/** "Thu 27 Nov": the day something happened, in the viewer's zone. */
function day(at: string): string {
    return new Date(at).toLocaleDateString([], {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
    });
}

/** One line a row, with a quiet line where a day ends. */
function wire(lines: AuditLine[]): WireLine[] {
    let lineDay = lines.length > 0 ? day(lines[0]!.at) : '';

    return lines.flatMap((line) => {
        const row: WireLine = {
            at: until(line.at),
            key: line.key,
            text: line.text,
            tone: line.wentWell ? 'ok' : undefined,
        };

        if (day(line.at) === lineDay) {
            return [row];
        }

        lineDay = day(line.at);

        return [{ at: '', key: '·', text: lineDay, tone: 'quiet' }, row];
    });
}

/** How a stream's signals are going: its tag, a note, and whether all is well. */
function streamItem(stream: StreamStatus) {
    const failed =
        stream.failed > 0 ? `${stream.failed} failed every attempt` : null;

    if (stream.status !== 'enabled') {
        return {
            title: stream.app,
            tag: stream.status === 'paused' ? 'Paused' : 'Disabled',
            note: failed,
            on: false,
        };
    }

    if (stream.queued > 0) {
        const tried = stream.triedAt
            ? [
                  `Answered ${stream.lastAnswer ?? 'nothing'} at ${until(stream.triedAt)}`,
                  stream.nextTryAt && `next try ${until(stream.nextTryAt)}`,
              ]
            : [];

        return {
            title: stream.app,
            tag: stream.triedAt
                ? `Retrying, ${stream.queued} queued`
                : `${stream.queued} queued`,
            note: [...tried, failed].filter(Boolean).join(' · ') || null,
            on: false,
        };
    }

    return stream.deliveredAt
        ? {
              title: stream.app,
              tag: `Delivered ${when(stream.deliveredAt)}`,
              note: failed,
              on: true,
          }
        : { title: stream.app, tag: 'None lately', note: failed, on: false };
}

function senderItem(sender: SignalSender) {
    return {
        title: sender.issuer,
        tag: sender.receivedAt
            ? `Received ${when(sender.receivedAt)}`
            : 'None lately',
        note: [
            sender.events.join(', ') || 'No event types',
            sender.app && `for ${sender.app}`,
        ]
            .filter(Boolean)
            .join(' · '),
        on: sender.receivedAt !== null,
    };
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="flex flex-col gap-1.5">
                <h1 class="text-[34px] leading-[1.08]">Activity</h1>
                <p class="max-w-[64ch] text-[15px] text-muted-ink">
                    What changed, who signed in where and what went to and from
                    other services, newest first.
                </p>
            </div>
            <form
                v-if="page.canExport && page.csrfToken"
                method="post"
                action="/api/admin/activity/export"
                aria-label="Export"
                class="flex flex-wrap items-center gap-2"
            >
                <input type="hidden" name="_token" :value="page.csrfToken" />
                <input
                    v-if="page.kind !== 'all'"
                    type="hidden"
                    name="kind"
                    :value="page.kind"
                />
                <UButton
                    color="neutral"
                    variant="outline"
                    type="submit"
                    name="format"
                    value="csv"
                >
                    Export CSV
                </UButton>
                <UButton
                    color="neutral"
                    variant="outline"
                    type="submit"
                    name="format"
                    value="jsonl"
                >
                    Export JSON Lines
                </UButton>
            </form>
        </div>

        <LinkChips aria-label="Filter activity">
            <LinkChip
                v-for="item in KINDS"
                :key="item.kind"
                :to="{ query: item.kind === 'all' ? {} : { kind: item.kind } }"
                :current="page.kind === item.kind"
            >
                {{ item.label }}
            </LinkChip>
        </LinkChips>

        <div
            class="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]"
        >
            <div class="flex min-w-0 flex-col gap-3">
                <p
                    v-if="page.lines.length === 0"
                    class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
                >
                    {{ current.none }}
                </p>
                <WireStrip
                    v-else
                    ref="strip"
                    tabindex="-1"
                    label="Activity, newest first"
                    caption="As it happened · newest first"
                    :time="day(page.lines[0]!.at)"
                    :lines="wire(page.lines)"
                />
                <ULink
                    v-if="page.before !== null"
                    raw
                    :to="{ query: { ...query, before: page.before } }"
                    class="self-start text-[13.5px] text-link underline-offset-3 hover:underline"
                >
                    Older →
                </ULink>
            </div>

            <div class="flex min-w-0 flex-col gap-5">
                <ActivitySignals
                    title="Signals sent"
                    :count="plural(page.sent.length, 'stream', 'streams')"
                    :items="page.sent.map(streamItem)"
                >
                    <template #none>No app has a stream.</template>
                    Queued signals keep their order.
                    <code
                        class="rounded-[5px] bg-paper px-1.5 py-px font-mono text-xs text-soft"
                        >lanyard:deliveries</code
                    >
                    lists the failed ones and sends them again.
                </ActivitySignals>
                <ActivitySignals
                    title="Signals received"
                    :count="plural(page.received.length, 'sender', 'senders')"
                    :items="page.received.map(senderItem)"
                >
                    <template #none>
                        No signal senders. Add one:
                        <code
                            class="rounded-[5px] bg-paper px-1.5 py-px font-mono text-xs text-soft"
                            >php artisan lanyard:signal-sender add</code
                        >
                    </template>
                </ActivitySignals>
            </div>
        </div>
    </template>
</template>
