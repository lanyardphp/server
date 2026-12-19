<script setup lang="ts">
import type { AppDetail } from '~/types/api';

/** The app's sign-in settings as they are; `fixed` shows only those the form doesn't change. */
const { app, fixed = false } = defineProps<{
    app: AppDetail;
    fixed?: boolean;
}>();
</script>

<template>
    <AppCard :title="fixed ? 'Set from the terminal' : 'Sign-in'">
        <dl>
            <template v-if="!fixed">
                <AppRow term="Minimum level">
                    <span class="flex flex-col items-start gap-1.5">
                        <UBadge v-if="app.minimumRaised">{{
                            app.minimumLevel
                        }}</UBadge>
                        <UBadge v-else color="neutral" variant="outline">{{
                            app.minimumLevel
                        }}</UBadge>
                        {{
                            app.minAcr
                                ? 'Its own minimum.'
                                : 'The provider’s minimum: it has none of its own.'
                        }}
                    </span>
                </AppRow>
                <template v-if="!app.metadataDocument">
                    <AppRow term="Consent">
                        {{
                            app.firstParty
                                ? 'Not asked: people sign in without being asked to consent.'
                                : 'Asked: each person consents before it gets anything.'
                        }}
                    </AppRow>
                    <AppRow term="Refresh tokens">
                        {{
                            app.refreshTokens
                                ? 'Given with each sign-in'
                                : 'None'
                        }}
                    </AppRow>
                    <AppRow term="Launcher">
                        <span
                            v-if="app.initiateLoginUri"
                            class="font-mono text-[12.5px] wrap-anywhere"
                            >{{ app.initiateLoginUri }}</span
                        >
                        <template v-else>Not in the launcher</template>
                    </AppRow>
                </template>
            </template>
            <AppRow term="Scopes">
                <span class="font-mono text-[12.5px]">{{
                    app.scopes.join(' ')
                }}</span>
            </AppRow>
            <AppRow term="Claims">
                <span v-if="app.claims.length" class="flex flex-col gap-1">
                    <span v-for="{ claim, path } in app.claims" :key="claim">
                        <span class="font-mono text-[12.5px]">{{ claim }}</span>
                        · from
                        <span class="font-mono text-[12.5px]">{{ path }}</span>
                    </span>
                </span>
                <template v-else>None of its own</template>
            </AppRow>
            <AppRow term="Subject">
                {{
                    app.sector
                        ? `Pairwise, shared with the other apps in ${app.sector}.`
                        : `Pairwise. ${app.name} sees its own ID for each person, never the one other apps see.`
                }}
            </AppRow>
        </dl>
        <p
            v-if="fixed"
            class="border-t border-hairline px-5 py-3 text-[13.5px] text-muted-ink"
        >
            Claims and resources change with
            <InlineCode>php artisan lanyard:client-settings</InlineCode>.
        </p>
    </AppCard>
</template>
