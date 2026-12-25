<script setup lang="ts">
import type { AdminNavGroup } from '~/types/api';

/**
 * The console's grouped nav. The link the page is under says so with
 * aria-current: the deepest one, so /admin/apps/new is under Apps. Overview's
 * /admin is only itself, so a page no link leads to (/admin/activate) is
 * under none.
 */
const { groups } = defineProps<{ groups: AdminNavGroup[] }>();
const emit = defineEmits<{ navigate: [] }>();

const route = useRoute();
const current = computed(
    () =>
        groups
            .flatMap((group) => group.items.map((item) => item.href))
            .filter(
                (href) =>
                    route.path === href ||
                    (href !== '/admin' && route.path.startsWith(`${href}/`)),
            )
            .sort((a, b) => b.length - a.length)[0],
);
</script>

<template>
    <nav aria-label="Admin" class="px-4 pt-2.5 pb-6">
        <section v-for="group in groups" :key="group.title">
            <h2
                class="mx-2.5 mt-4.5 mb-1.5 font-sans text-xs font-medium tracking-normal text-muted-ink"
            >
                {{ group.title }}
            </h2>
            <ul class="flex flex-col gap-0.5">
                <li v-for="item in group.items" :key="item.title">
                    <ULink
                        raw
                        :to="item.href"
                        :active="item.href === current"
                        :aria-current="
                            item.href === current ? 'page' : undefined
                        "
                        class="group/nav flex h-9 items-center justify-between gap-3 rounded-lg px-2.5 text-sm font-medium text-soft hover:bg-ground-2 hover:text-ink aria-[current=page]:bg-paper aria-[current=page]:text-ink aria-[current=page]:inset-ring aria-[current=page]:inset-ring-line"
                        @click="emit('navigate')"
                    >
                        {{ item.title }}
                        <span
                            v-if="item.count !== undefined"
                            class="font-mono text-xs text-muted-ink group-aria-[current=page]/nav:text-link"
                        >
                            {{ item.count }}
                        </span>
                    </ULink>
                </li>
            </ul>
        </section>
    </nav>
</template>
