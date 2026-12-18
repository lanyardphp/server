<script setup lang="ts">
export type WireLine = {
    /** A time, shown in its own column when any line has one. */
    at?: string;
    /** The verb or status code; "·" for a quiet line. */
    key: string;
    text: string;
    /** "ok" for a successful response (the only green), "quiet" for a note. */
    tone?: 'ok' | 'quiet';
};

/**
 * What went over the wire, as a dark strip in both themes: a caption row,
 * then one line per step in mono, with the verb in its own column. `label`
 * is its accessible name ("Recent deliveries to Billing").
 */
const {
    label,
    caption = 'On the wire',
    time,
    lines,
} = defineProps<{
    label: string;
    caption?: string;
    time?: string;
    lines: WireLine[];
}>();

const timed = computed(() => lines.some((line) => line.at !== undefined));
</script>

<template>
    <div
        role="group"
        :aria-label="label"
        class="min-w-0 rounded-field bg-wire-ground px-4 pt-3 pb-3.5 font-mono text-[12.5px] leading-[1.7] text-wire-ink"
    >
        <div
            class="mb-2 flex justify-between gap-3 font-sans text-xs text-wire-dim"
        >
            <span>{{ caption }}</span>
            <span v-if="time" class="font-mono">{{ time }}</span>
        </div>
        <ol>
            <li
                v-for="(line, index) in lines"
                :key="index"
                class="grid gap-x-2.5 wrap-anywhere"
                :class="
                    timed
                        ? 'grid-cols-[4.2em_4.4em_1fr]'
                        : 'grid-cols-[4.4em_1fr]'
                "
            >
                <span v-if="timed" class="text-wire-dim">{{ line.at }}</span>
                <span
                    :class="
                        line.tone === 'quiet'
                            ? 'text-wire-dim'
                            : 'text-wire-key'
                    "
                >
                    {{ line.key }}
                </span>
                <span
                    :class="{
                        'text-wire-ok': line.tone === 'ok',
                        'text-wire-dim': line.tone === 'quiet',
                    }"
                >
                    {{ line.text }}
                </span>
            </li>
        </ol>
    </div>
</template>
