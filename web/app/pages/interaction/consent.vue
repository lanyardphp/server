<script setup lang="ts">
import type { ConsentInteraction } from '~/types/api';

const session = await useSession();
const page = ref(await loadInteraction<ConsentInteraction>('consent'));
const answering = ref<'allow' | 'deny' | null>(null);

/** "Allow App", or for a first-party app on this device "Continue to App". */
const title = computed(() => {
    if (page.value === null) {
        return 'Something went wrong';
    }

    const client = page.value.client.name;

    return page.value.continue ? `Continue to ${client}` : `Allow ${client}`;
});

useHead({ title });

/**
 * "Continue to App" may not fit beside Cancel: the labels wrap, as tall as
 * they need, inside a name too long for a line if they must.
 */
const wrapping =
    'h-auto min-h-11 py-2.5 leading-snug text-center whitespace-normal text-balance wrap-anywhere';

async function answer(decision: 'allow' | 'deny') {
    answering.value = decision;
    const reply = await decide('consent', { decision });

    if (!reply.ok && reply.to === null) {
        page.value = null;
    }
}
</script>

<template>
    <InteractionLayout v-if="page" :tenant="session.name" :title="`${title}?`">
        <template #lead>
            <p v-if="page.continue">
                {{ page.client.name }} is an app on this device. It asked to
                sign you in{{
                    page.app ? ` and use ${page.app.name} for you` : ''
                }}.
            </p>
            <p v-else>
                {{ page.client.name }} wants to
                {{
                    page.app
                        ? `use ${page.app.name} for you`
                        : `sign you in with your ${session.name} account`
                }}. It will be able to:
            </p>
        </template>

        <ul
            v-if="!page.continue"
            aria-label="What it will be able to do"
            class="rounded-field border border-line text-sm text-soft"
        >
            <li
                v-for="scope in page.scopes"
                :key="scope.name"
                class="flex items-start gap-2.5 border-b border-hairline px-3 py-2.5 last:border-b-0"
            >
                <UIcon
                    name="i-lucide-check"
                    class="mt-0.5 size-4 shrink-0 text-signal"
                    aria-hidden="true"
                />
                <span>
                    {{ scope.description }}
                    <span v-if="scope.remembered" class="text-muted-ink">
                        (allowed before)
                    </span>
                </span>
            </li>
        </ul>

        <dl
            class="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1 rounded-field bg-ground-2 px-3 py-2.5 text-[13px] text-muted-ink"
        >
            <template v-if="page.client.host">
                <dt>Published by</dt>
                <dd class="font-mono text-xs wrap-anywhere text-soft">
                    {{ page.client.host }}
                </dd>
            </template>
            <dt>Sends you back to</dt>
            <dd class="font-mono text-xs wrap-anywhere text-soft">
                {{ page.redirectHost }}
            </dd>
        </dl>

        <p
            v-if="page.loopback"
            class="flex items-start gap-2 rounded-field border border-line px-3 py-2.5 text-sm text-ink"
        >
            <UIcon
                name="i-lucide-circle-exclamation-point"
                class="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
            />
            <span>
                This app runs on your device, and {{ session.name }} can’t check
                that it is the app it says it is. Only continue if you just
                started signing in to it yourself.
            </span>
        </p>

        <div class="grid grid-cols-2 gap-2">
            <UButton
                color="neutral"
                variant="outline"
                size="lg"
                block
                :class="wrapping"
                :disabled="answering !== null"
                @click="answer('deny')"
            >
                <Spinner v-if="answering === 'deny'" />
                {{ page.continue ? 'Cancel' : 'Deny' }}
            </UButton>
            <UButton
                size="lg"
                block
                :class="wrapping"
                :disabled="answering !== null"
                @click="answer('allow')"
            >
                <Spinner v-if="answering === 'allow'" />
                {{
                    page.continue ? `Continue to ${page.client.name}` : 'Allow'
                }}
            </UButton>
        </div>
    </InteractionLayout>

    <InteractionError
        v-else
        :tenant="session.name"
        :reason="INTERACTION_EXPIRED"
        :take-focus="answering !== null"
    />
</template>
