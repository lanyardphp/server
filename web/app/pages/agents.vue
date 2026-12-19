<script setup lang="ts">
import type { Agent, AgentsPage } from '~/types/api';

useHead({ title: 'Your agents' });

const session = await useSession();
const { data: page, reload } = await usePageData<AgentsPage>();

const revoking = ref<string | null>(null);
const refused = ref(false);

async function revoke(agent: Agent) {
    revoking.value = agent.clientId;
    const answer = await call('POST', '/api/agents/revoke', {
        client_id: agent.clientId,
    });
    revoking.value = null;
    refused.value = !answer.ok && answer.to === null;
    await reload();
}

function allowedAndUsed(agent: Agent): string {
    return [
        agent.consentedAt && `allowed ${ago(agent.consentedAt)}`,
        agent.lastUsedAt && `last used ${ago(agent.lastUsedAt)}`,
    ]
        .filter(Boolean)
        .join(' · ');
}
</script>

<template>
    <PersonLayout
        v-if="page && session.user"
        :tenant="session.name"
        :user="session.user"
    >
        <div
            class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-7 px-4 pt-8 pb-14 sm:px-6"
        >
            <div class="space-y-1">
                <h1 class="text-[30px] leading-[1.1] font-medium">
                    Your agents
                </h1>
                <p class="max-w-prose text-[15px] text-muted-ink">
                    Apps and AI agents you allowed to act for you, or that can
                    still use one of your apps. Revoke one to take back what you
                    allowed it.
                </p>
            </div>

            <InsetCard
                v-if="page.agents.length === 0"
                class="items-center gap-2 px-6 py-10 text-center"
            >
                <UIcon
                    name="i-lucide-bot"
                    class="size-6 text-muted-ink"
                    aria-hidden="true"
                />
                <p class="text-sm font-medium">Nothing acts for you yet</p>
                <p class="max-w-sm text-sm text-muted-ink">
                    When you allow an app or an AI agent to use your account, it
                    shows up here, and you can take it back at any time.
                </p>
            </InsetCard>

            <div v-else class="space-y-2">
                <InsetCard>
                    <InsetCardList>
                        <li
                            v-for="agent in page.agents"
                            :key="agent.clientId"
                            class="flex items-start justify-between gap-4 px-3.5 py-3 text-[13.5px] text-soft"
                        >
                            <div class="min-w-0 space-y-1">
                                <p class="font-semibold text-ink">
                                    {{ agent.name }}
                                    <span
                                        v-if="agent.host"
                                        class="ml-2 font-mono text-xs font-normal text-muted-ink"
                                        >{{ agent.host }}</span
                                    >
                                </p>
                                <p v-if="agent.apps.length > 0">
                                    Uses {{ agent.apps.join(', ') }}
                                </p>
                                <ul
                                    v-if="agent.scopes.length > 0"
                                    class="list-disc pl-4 text-muted-ink"
                                >
                                    <li
                                        v-for="scope in agent.scopes"
                                        :key="scope"
                                    >
                                        {{ scope }}
                                    </li>
                                </ul>
                                <p class="text-[12.5px] text-muted-ink">
                                    {{ allowedAndUsed(agent) }}
                                </p>
                            </div>
                            <UButton
                                color="neutral"
                                variant="outline"
                                size="lg"
                                :disabled="revoking !== null"
                                :aria-label="`Revoke ${agent.name}`"
                                @click="revoke(agent)"
                            >
                                Revoke
                            </UButton>
                        </li>
                    </InsetCardList>
                </InsetCard>
                <!-- The refusal is the API’s, worded for operators; the list
                already shows what acts for you now. -->
                <InputError
                    v-if="refused"
                    message="That agent isn’t on your list any more. The list above is up to date."
                />
            </div>
        </div>
    </PersonLayout>
</template>
