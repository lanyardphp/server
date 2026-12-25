<script setup lang="ts">
import type {
    AdminNavGroup,
    AdminRoleTag,
    BreakGlass,
    SignedInUser,
} from '~/types/api';

/**
 * The admin console's frame: a flat header with Lanyard's mark, the
 * issuer's host and each admin role active now with its end, leading to
 * where it ends early, then the grouped nav beside the page. Below md the
 * nav opens as a sheet from the header's "Toggle sidebar" button; with no
 * link to show (someone never made an admin, or with no role active)
 * there's neither. While an owner is activated from the shell
 * (break-glass), every admin sees it above the page.
 */
const { nav, roles, breakGlass, user } = defineProps<{
    nav: AdminNavGroup[];
    roles: AdminRoleTag[];
    breakGlass: BreakGlass[];
    user: SignedInUser | null;
}>();

const host = location.host;
const route = useRoute();
const sheetOpen = ref(false);

const activeRoleLabels = computed(() =>
    roles.flatMap((role) =>
        role.activeUntil === null
            ? []
            : [`${roleName(role)} · until ${until(role.activeUntil)}`],
    ),
);
</script>

<template>
    <div class="flex min-h-svh flex-col">
        <header
            class="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-3 border-b border-hairline px-4 py-2.5 sm:px-6"
        >
            <UButton
                v-if="nav.length > 0"
                color="neutral"
                variant="ghost"
                icon="i-lucide-panel-left-open"
                aria-label="Toggle sidebar"
                :aria-expanded="sheetOpen"
                class="size-7 md:hidden"
                @click="sheetOpen = !sheetOpen"
            />
            <ULink
                raw
                to="/admin"
                aria-label="Lanyard admin, home"
                class="flex items-center gap-2.5 rounded-md text-ink"
            >
                <LanyardMark class="size-7" />
                <span class="font-display text-xl font-semibold">Lanyard</span>
            </ULink>
            <span
                class="rounded-[6px] border border-line px-[7px] py-0.5 font-mono text-xs text-soft"
            >
                {{ host }}
            </span>
            <ULink
                v-for="label in activeRoleLabels"
                :key="label"
                raw
                to="/admin/activate"
                :aria-current="
                    route.path === '/admin/activate' ? 'page' : undefined
                "
                class="rounded-md"
            >
                <UBadge>{{ label }}</UBadge
                ><span class="sr-only">, your admin roles</span>
            </ULink>
            <div class="flex-1" />
            <ThemeSwitch />
            <UserMenu v-if="user" :user="user" />
        </header>

        <div class="flex flex-1 items-start">
            <div
                v-if="nav.length > 0"
                class="hidden w-64 shrink-0 bg-ground text-soft md:flex md:flex-col"
            >
                <AdminNav :groups="nav" />
            </div>
            <USlideover
                v-if="nav.length > 0"
                v-model:open="sheetOpen"
                side="left"
                title="Sidebar"
                description="Displays the mobile sidebar."
            >
                <template #content>
                    <AdminNav :groups="nav" @navigate="sheetOpen = false" />
                </template>
            </USlideover>
            <main
                class="flex max-w-[1140px] min-w-0 flex-1 flex-col gap-5 px-4 pt-7 pb-14 sm:px-8"
            >
                <UAlert
                    v-for="owner in breakGlass"
                    :key="owner.name"
                    role="alert"
                    icon="i-lucide-circle-exclamation-point"
                    :title="`Break-glass owner access for ${owner.name}, until ${until(owner.activeUntil)}`"
                />
                <slot />
            </main>
        </div>
    </div>
</template>
