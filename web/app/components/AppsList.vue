<script setup lang="ts">
import type { AppsPage, ConsoleApp } from '~/types/api';

/**
 * The console's apps list: a chip per kind, a row per app, and below them
 * the access requests waiting for this admin and the signing key. On the
 * Agents page it's the list of the apps known by their metadata document,
 * each with how many people allowed it, and nothing else.
 */
const { page } = defineProps<{ page: AppsPage }>();

const KINDS = [
    { kind: null, label: 'All' },
    { kind: 'confidential', label: 'Confidential' },
    { kind: 'public', label: 'Public, with PKCE' },
    { kind: 'metadata-document', label: 'Metadata document' },
    { kind: 'retired', label: 'Retired' },
];

const title = computed(() => (page.agents ? 'Agents' : 'Apps'));

/** A retired app's row is dimmed: its text in off-ink. */
function dim(app: ConsoleApp): string | undefined {
    return app.retired ? 'text-off-ink' : undefined;
}

function retiredLabel(at: string | null): string {
    return at ? `Retired ${when(at)}` : 'Retired';
}

/** A UUID as its start and end ("a7f3c1d2…9e04"); a metadata document's URL as it is. */
function shortId(id: string): string {
    return id.length === 36 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}
</script>

<template>
    <div class="flex flex-wrap items-end justify-between gap-4">
        <ConsoleHeading :title="title">
            <template v-if="page.agents">
                Apps known by their metadata document, which act for the people
                who allow them.
            </template>
            <template v-else>
                Every app that signs people in here. Or from the terminal:
                <InlineCode>php artisan lanyard:client</InlineCode>
            </template>
        </ConsoleHeading>
        <UButton v-if="page.canAddApp" to="/admin/apps/new">Add app</UButton>
    </div>

    <LinkChips v-if="page.counts" aria-label="Filter apps">
        <LinkChip
            v-for="chip in KINDS"
            :key="chip.label"
            :to="{ query: chip.kind ? { kind: chip.kind } : {} }"
            :current="(page.kind ?? null) === chip.kind"
            :count="page.counts[chip.kind ?? 'all'] ?? 0"
        >
            {{ chip.label }}
        </LinkChip>
    </LinkChips>

    <p
        v-if="page.apps.length === 0"
        class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
    >
        <template v-if="page.agents">
            No agents yet. One shows here once someone signs in to it.
        </template>
        <template v-else-if="page.kind">No apps of this kind.</template>
        <template v-else>No apps yet.</template>
    </p>
    <DataTable v-else :label="title">
        <thead>
            <tr>
                <th>App</th>
                <th>Client ID</th>
                <th>Kind</th>
                <th>Minimum level</th>
                <th>Who has access</th>
                <th>Logout and signals</th>
                <th>Last sign-in</th>
            </tr>
        </thead>
        <tbody>
            <tr v-for="app in page.apps" :key="app.id">
                <td>
                    <div class="flex items-center gap-2.5">
                        <span
                            aria-hidden="true"
                            class="grid size-8 flex-none place-items-center rounded-[9px] border border-hairline bg-ground-2 text-[13px] font-semibold"
                            :class="dim(app) ?? 'text-ink'"
                        >
                            {{ app.name.charAt(0).toUpperCase() }}
                        </span>
                        <div>
                            <ULink
                                raw
                                :to="appPath(app.id)"
                                class="block rounded-sm font-semibold underline-offset-3 hover:underline"
                                :class="dim(app) ?? 'text-ink'"
                            >
                                {{ app.name }}
                            </ULink>
                            <div
                                v-if="app.host"
                                class="text-[12.5px] text-muted-ink"
                            >
                                {{ app.host }}
                            </div>
                        </div>
                    </div>
                </td>
                <td class="font-mono text-xs" :class="dim(app)" :title="app.id">
                    {{ shortId(app.id) }}
                </td>
                <td :class="dim(app)">{{ app.kind }}</td>
                <td>
                    <UBadge v-if="app.minimumRaised && !app.retired">
                        {{ app.minimumLevel }}
                    </UBadge>
                    <UBadge v-else color="neutral" variant="outline">
                        {{ app.minimumLevel }}
                    </UBadge>
                </td>
                <td :class="dim(app)">{{ app.access }}</td>
                <td>
                    <UBadge v-if="app.signals === 'Stream on'">
                        {{ app.signals }}
                    </UBadge>
                    <UBadge v-else color="neutral" variant="outline">
                        {{ app.signals ?? retiredLabel(app.retiredAt) }}
                    </UBadge>
                </td>
                <td class="font-mono text-xs" :class="dim(app)">
                    {{ app.lastSignInAt ? when(app.lastSignInAt) : 'Never' }}
                </td>
            </tr>
        </tbody>
    </DataTable>

    <div
        v-if="!page.agents"
        class="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5"
    >
        <ConsolePanel title="Waiting for you">
            <template #aside>
                <ULink
                    raw
                    to="/admin/requests"
                    class="text-[13.5px] text-link underline-offset-3 hover:underline"
                >
                    Review requests →
                </ULink>
            </template>
            <p v-if="!page.waiting?.length" class="text-[13.5px] text-soft">
                No access requests are waiting for you.
            </p>
            <ul v-else class="flex flex-col gap-2 text-[13.5px] text-soft">
                <li
                    v-for="(request, index) in page.waiting"
                    :key="index"
                    class="flex gap-3"
                >
                    <span
                        class="w-11 flex-none font-mono text-xs text-muted-ink"
                    >
                        {{ request.at ? when(request.at) : '' }}
                    </span>
                    <span>
                        <b class="font-semibold text-ink">{{ request.name }}</b>
                        asks for {{ request.app }}
                    </span>
                </li>
            </ul>
        </ConsolePanel>

        <ConsolePanel title="Signing key">
            <template v-if="page.signingKey" #aside>
                <UBadge>Current</UBadge>
            </template>
            <p v-if="!page.signingKey" class="text-[13.5px] text-soft">
                No signing key yet. Make one:
                <code
                    class="rounded-[5px] bg-paper px-1.5 py-px font-mono text-[12.5px] text-soft"
                    >php artisan lanyard:keys:rotate</code
                >
            </p>
            <dl
                v-else
                class="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-[13.5px]"
            >
                <dt class="text-muted-ink">Key ID</dt>
                <dd class="font-mono text-[12.5px] break-all text-ink">
                    {{ page.signingKey.kid }}
                </dd>
                <dt class="text-muted-ink">Rotated</dt>
                <dd class="text-soft">
                    {{
                        page.signingKey.rotatedAt
                            ? `${when(page.signingKey.rotatedAt)}, the previous key still published`
                            : 'Not yet'
                    }}
                </dd>
                <dt class="text-muted-ink">Rotate</dt>
                <dd class="text-soft">
                    <ULink
                        raw
                        to="/admin/keys"
                        class="text-link underline underline-offset-4 hover:text-ink"
                        >Signing keys</ULink
                    >, or
                    <code
                        class="rounded-[5px] bg-paper px-1.5 py-px font-mono text-[12.5px] text-soft"
                        >php artisan lanyard:keys:rotate</code
                    >
                </dd>
            </dl>
        </ConsolePanel>
    </div>
</template>
