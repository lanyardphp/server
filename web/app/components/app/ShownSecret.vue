<script setup lang="ts">
import type { ShownSecret } from '~/types/api';

/**
 * An app's secret, shown this once on its page: the server sent it with
 * the answer that made it, kept none of it and told the browser to store
 * none of it. "Done", or reloading, shows the app's page without it.
 */
const { shown } = defineProps<{ shown: ShownSecret }>();
const emit = defineEmits<{ done: [] }>();

const title = computed(() =>
    shown.created
        ? `${shown.app.name} is registered`
        : `A new secret for ${shown.app.name}`,
);
useHead({ title });

const credentials = computed(() => [
    { term: 'Client ID', value: shown.app.id, label: 'client ID' },
    { term: 'Client secret', value: shown.secret, label: 'client secret' },
]);
</script>

<template>
    <ConsoleHeading :title="title">
        Copy the secret into {{ shown.app.name }} now. Lanyard keeps only a
        hash, so this is the only time it’s shown.
    </ConsoleHeading>

    <section
        aria-label="Credentials"
        class="max-w-[760px] rounded-card border border-line bg-paper"
    >
        <dl>
            <div
                v-for="row in credentials"
                :key="row.term"
                class="grid grid-cols-[minmax(120px,30%)_1fr] items-start gap-x-4 gap-y-1.5 border-b border-hairline px-5 py-3 text-[13.5px] last:border-b-0"
            >
                <dt class="text-muted-ink">{{ row.term }}</dt>
                <dd class="flex flex-wrap items-center gap-2">
                    <span
                        class="font-mono text-[12.5px] wrap-anywhere text-ink"
                        >{{ row.value }}</span
                    >
                    <CopyButton :value="row.value" :label="row.label" />
                </dd>
            </div>
        </dl>
        <p
            v-if="!shown.created"
            class="border-t border-hairline px-5 py-3 text-[13.5px] text-soft"
        >
            {{
                shown.previousSecretUntil
                    ? `The secret it replaces keeps working until ${dateTime(shown.previousSecretUntil)}.`
                    : 'The secret it replaces has stopped working.'
            }}
        </p>
    </section>

    <UButton
        :to="appPath(shown.app.id)"
        class="self-start"
        @click="emit('done')"
    >
        Done
    </UButton>
</template>
