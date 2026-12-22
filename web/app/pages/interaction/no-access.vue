<script setup lang="ts">
import type { NoAccessInteraction } from '~/types/api';

const session = await useSession();
const page = ref(await loadInteraction<NoAccessInteraction>('no-access'));
const reason = ref('');
const refused = ref<string | null>(null);
/**
 * The answer sent, if any. One only: the handle is used once it counts, so
 * a second, sent while the browser leaves for where the first went, would
 * find it gone and say the page had expired. The way back is a link, which
 * nothing disables.
 */
const answering = ref<'ask' | 'leave' | null>(null);

/**
 * The way back to the app is Lanyard's answer to leaving, so the link
 * points at this page: opened in a new tab, it shows the page again.
 */
const here = useRoute().fullPath;

useHead({ title: () => (page.value ? 'No access' : 'Something went wrong') });

async function ask() {
    if (answering.value !== null) {
        return;
    }

    answering.value = 'ask';
    const answer = await decide('no-access', { reason: reason.value });

    if (answer.ok || answer.to !== null) {
        return;
    }

    if (answer.error?.status === 404) {
        page.value = null;

        return;
    }

    answering.value = null;
    refused.value = answer.errors.reason ?? answer.message;
}

async function leave() {
    if (answering.value !== null) {
        return;
    }

    answering.value = 'leave';
    const answer = await decide('no-access', { decision: 'leave' });

    if (!answer.ok && answer.to === null) {
        page.value = null;
    }
}
</script>

<template>
    <InteractionLayout
        v-if="page"
        :tenant="session.name"
        :title="`You can’t use ${page.client.name}`"
    >
        <template #mark>
            <svg
                role="img"
                aria-label="Not yours yet"
                viewBox="0 0 40 40"
                class="size-10"
            >
                <circle cx="20" cy="20" r="17" class="fill-off-ink" />
                <path
                    d="M13 20h14"
                    stroke-width="3"
                    stroke-linecap="round"
                    class="stroke-paper"
                />
            </svg>
        </template>

        <template #lead>
            <template v-if="page.pending">
                <UBadge color="neutral" variant="outline"
                    >Request pending</UBadge
                >
                <p>
                    You’ve asked for access to {{ page.client.name }}. The
                    decision shows on
                    <TextLink to="/dashboard">your apps page</TextLink>; once
                    it’s approved, sign in to {{ page.client.name }} again.
                </p>
            </template>
            <p v-else-if="page.requestable">
                Your account hasn’t been given access to
                {{ page.client.name }}. You can ask whoever looks after it; the
                decision shows on
                <TextLink to="/dashboard">your apps page</TextLink>.
            </p>
            <p v-else>
                Your account hasn’t been given access to
                {{ page.client.name }}. Whoever looks after it can give you
                access.
            </p>
        </template>

        <form
            v-if="page.requestable && !page.pending"
            class="flex flex-col gap-[18px]"
            @submit.prevent="ask"
        >
            <Field
                label="Why you need it (optional)"
                :error="refused ?? undefined"
            >
                <UInput
                    v-model="reason"
                    name="reason"
                    size="lg"
                    class="w-full"
                    maxlength="500"
                />
            </Field>

            <div class="grid gap-2">
                <UButton
                    type="submit"
                    size="lg"
                    block
                    :disabled="answering !== null"
                >
                    <Spinner v-if="answering === 'ask'" />
                    Ask for access
                </UButton>
                <ActionLink :to="here" @click.prevent="leave">
                    Back to {{ page.client.name }}
                </ActionLink>
            </div>
        </form>

        <ActionLink v-else :to="here" @click.prevent="leave">
            Back to {{ page.client.name }}
        </ActionLink>
    </InteractionLayout>

    <InteractionError
        v-else
        :tenant="session.name"
        :reason="INTERACTION_EXPIRED"
        :take-focus="answering !== null"
    />
</template>
