<script setup lang="ts">
/**
 * A panel of the signals going one way: a row for each stream or sender
 * with how it's going as a tag, "on" while all is well. What it says when
 * there are none goes in the `none` slot, a note below the rows in the
 * default one.
 */
const { title, count, items } = defineProps<{
    title: string;
    count: string;
    items: { title: string; note: string | null; tag: string; on: boolean }[];
}>();
</script>

<template>
    <ConsolePanel :title="title">
        <template #aside>
            <span class="text-[13px] text-muted-ink">{{ count }}</span>
        </template>
        <p v-if="items.length === 0" class="text-[13.5px] text-soft">
            <slot name="none" />
        </p>
        <ul
            v-else
            class="rounded-[10px] border border-line bg-paper text-[13.5px] text-soft"
        >
            <li
                v-for="(item, index) in items"
                :key="index"
                class="flex items-start justify-between gap-3 border-b border-hairline px-3.5 py-2.5 last:border-b-0"
            >
                <span class="flex min-w-0 flex-col gap-0.5">
                    <b class="font-semibold wrap-anywhere text-ink">{{
                        item.title
                    }}</b>
                    <span v-if="item.note" class="text-[12.5px] text-muted-ink">
                        {{ item.note }}
                    </span>
                </span>
                <UBadge v-if="item.on">{{ item.tag }}</UBadge>
                <UBadge v-else color="neutral" variant="outline">{{
                    item.tag
                }}</UBadge>
            </li>
        </ul>
        <p v-if="$slots.default" class="text-[13px] text-muted-ink">
            <slot />
        </p>
    </ConsolePanel>
</template>
