<script setup lang="ts">
/**
 * One app as a letter: when its person last signed in there (the grant;
 * the method and level aren't kept per app), its name, and a Signal Blue
 * seal for a sign in today or a dashed ring for none. It links to the
 * app's own sign in.
 */
const { app, lastSignedInAt } = defineProps<{
    app: { name: string; url: string };
    lastSignedInAt: string | undefined;
}>();

const today = computed(
    () => lastSignedInAt !== undefined && isToday(lastSignedInAt),
);
const signedIn = computed(() => {
    if (lastSignedInAt === undefined) {
        return 'Not opened yet';
    }

    return today.value
        ? `Signed in at ${timeOrDate(lastSignedInAt)}`
        : `Last signed in ${ago(lastSignedInAt)}`;
});
</script>

<template>
    <a
        :href="app.url"
        :aria-label="`${app.name}, ${signedIn.toLowerCase()}`"
        class="flex min-h-26 flex-col justify-between gap-6 rounded-[10px] border border-line bg-paper px-4 py-3.5 text-ink shadow-lift transition-colors duration-150 hover:border-soft"
    >
        <span
            class="text-xs font-medium tabular-nums"
            :class="today ? 'text-link' : 'text-muted-ink'"
        >
            {{ signedIn }}
        </span>
        <span class="flex items-end justify-between gap-3">
            <span class="text-[17px] font-semibold">{{ app.name }}</span>
            <svg
                viewBox="0 0 14 14"
                aria-hidden="true"
                class="size-3.5 flex-none"
            >
                <template v-if="today">
                    <circle cx="7" cy="7" r="6" class="fill-signal" />
                    <path
                        d="M4.2 7l1.9 1.9 3.7-3.9"
                        fill="none"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        class="stroke-white"
                    />
                </template>
                <circle
                    v-else
                    cx="7"
                    cy="7"
                    r="5.5"
                    fill="none"
                    stroke-width="1.5"
                    stroke-dasharray="2 2"
                    class="stroke-off-ink"
                />
            </svg>
        </span>
    </a>
</template>
