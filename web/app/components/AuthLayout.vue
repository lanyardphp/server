<script setup lang="ts">
/**
 * The sign-in pages: whose sign-in this is and the theme switch above a
 * paper card, the host and "Runs on Lanyard" below it. The sign-in page
 * itself stands on the ridge field. Pages that draw their own heading (the
 * sign-in page, the challenge) leave the title out.
 */
const {
    tenant,
    title,
    description,
    ridge = false,
} = defineProps<{
    tenant: string;
    title?: string;
    description?: string;
    ridge?: boolean;
}>();

const host = location.host;
</script>

<template>
    <div class="relative flex min-h-svh flex-col overflow-hidden">
        <RidgeField v-if="ridge" />

        <header
            class="relative flex items-center justify-between gap-3 px-4 py-5 sm:px-6"
        >
            <TenantMark :name="tenant" />
            <ThemeSwitch />
        </header>

        <main class="relative grid flex-1 place-items-center px-4 pt-6 pb-10">
            <div
                class="w-full max-w-[400px] rounded-card border border-line bg-paper px-6 pt-8 pb-7 shadow-float sm:px-7"
            >
                <div v-if="title" class="mb-6 space-y-2 text-center">
                    <h1 class="text-[28px] leading-tight font-medium">
                        {{ title }}
                    </h1>
                    <p
                        v-if="description"
                        class="text-[15px] text-balance text-muted-ink"
                    >
                        {{ description }}
                    </p>
                </div>
                <slot />
            </div>
        </main>

        <footer
            class="relative flex flex-wrap justify-center gap-x-5 gap-y-2 px-6 pt-4 pb-6 text-[13px] text-muted-ink"
        >
            <span class="font-mono text-xs">{{ host }}</span>
            <span>Runs on Lanyard</span>
        </footer>
    </div>
</template>
