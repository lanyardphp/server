<script setup lang="ts">
import {
    useChallenge,
    type Challenge,
    type Purpose,
} from '@entity/keyring/vue-headless';
import { ChallengeCode, ChallengeKey, ChallengePassword } from '#components';
import type { ChallengePage } from '~/types/api';

/**
 * The challenge itself, from props its page loaded: the heading for what's
 * asked, the factor's form, "don't ask again" and "try another way". One
 * component per factor: adding a factor on the server? Add a line here.
 */
const { purpose, page } = defineProps<{
    purpose: Purpose;
    page: ChallengePage;
}>();

// Given its props, it always has some: Keyring's flow only swaps them.
const challenge = useChallenge(
    purpose,
    {
        password: ChallengePassword,
        totp: ChallengeCode,
        'email-code': ChallengeCode,
        recovery: ChallengeCode,
        passkey: ChallengeKey,
        'security-key': ChallengeKey,
    },
    { props: page, navigate: go },
) as Challenge;

const showAlternatives = ref(false);
// What the server added beside Keyring's props, on every load: the app, and
// on the confirm page whether it's the admin console asking.
const app = computed(() => (challenge.props as ChallengePage).app ?? null);
const heading = computed(() =>
    challengeHeading(
        challenge.props,
        app.value,
        (challenge.props as ChallengePage).for ?? null,
    ),
);
const unknownFactor = computed(
    () => `This page doesn’t know the “${challenge.props.factor}” factor yet.`,
);

useHead({ title: () => heading.value.title });
</script>

<template>
    <div class="grid gap-4.5">
        <header class="grid gap-4.5">
            <NoSessionYet v-if="purpose === 'login'" small />
            <NeedsRecentCheck v-else />
            <div class="grid gap-2">
                <h1 class="text-[23px] leading-[1.15] font-medium">
                    {{ heading.title }}
                </h1>
                <p
                    v-if="purpose === 'login' && app"
                    class="text-[14.5px] text-muted-ink"
                >
                    to continue to
                    <b class="font-semibold text-ink">{{ app }}</b>
                </p>
                <p class="text-[14.5px] leading-normal text-muted-ink">
                    {{ heading.description }}
                    <span
                        v-if="heading.recipient"
                        class="block font-medium text-ink"
                    >
                        {{ heading.recipient }}
                    </span>
                </p>
            </div>
        </header>

        <component
            :is="challenge.component"
            v-if="challenge.component"
            :key="`${challenge.props.factor}:${challenge.props.authenticator.id}`"
            :challenge="challenge"
        />
        <InputError v-else :message="unknownFactor" />

        <InputError v-if="challenge.error" :message="challenge.error" />

        <UCheckbox
            v-if="challenge.props.canTrustDevice"
            v-model="challenge.form.trust"
            label="Don't ask again on this device"
        />

        <div
            v-if="challenge.props.alternatives.length > 0"
            class="-mx-6 -mb-7 rounded-b-card border-t border-hairline bg-ground-2 px-6 py-4 sm:-mx-7 sm:px-7"
        >
            <p class="text-center text-[13px] text-muted-ink">
                Can’t use this?
                <button
                    type="button"
                    :aria-expanded="showAlternatives"
                    aria-controls="alternatives"
                    class="font-medium text-ink underline decoration-hairline underline-offset-4 hover:decoration-current focus-visible:decoration-current"
                    @click="showAlternatives = !showAlternatives"
                >
                    Try another way
                </button>
            </p>

            <ul
                v-if="showAlternatives"
                id="alternatives"
                class="mt-4 grid gap-1 rounded-xl border border-line bg-paper p-1"
            >
                <li
                    v-for="option in challenge.props.alternatives"
                    :key="`${option.factor}:${option.id}`"
                >
                    <button
                        type="button"
                        class="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 hover:bg-ground-2"
                        @click="challenge.switchTo(option)"
                    >
                        <span
                            class="flex size-8 shrink-0 items-center justify-center rounded-full bg-ground-2 text-muted-ink"
                        >
                            <UIcon
                                :name="
                                    factorIcons[option.factor] ??
                                    'i-lucide-key-round'
                                "
                                class="size-4"
                                aria-hidden="true"
                            />
                        </span>
                        <span class="grid min-w-0 flex-1">
                            <span class="truncate text-sm font-medium">
                                {{ option.name }}
                            </span>
                            <span class="truncate text-xs text-muted-ink">
                                {{
                                    option.hint ??
                                    factorLabels[option.factor] ??
                                    option.factor
                                }}
                            </span>
                        </span>
                        <UIcon
                            name="i-lucide-chevron-right"
                            class="size-4 text-muted-ink transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                        />
                    </button>
                </li>
            </ul>
        </div>
    </div>
</template>
