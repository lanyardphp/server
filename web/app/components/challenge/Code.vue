<script setup lang="ts">
import type { Challenge } from '@entity/keyring/vue-headless';

/**
 * A code: from an authenticator app, an email, or one of the recovery
 * codes. An emailed code is sent once asked for.
 */
const { challenge } = defineProps<{ challenge: Challenge }>();

const sendsCodes = computed(() => challenge.props.factor === 'email-code');
const length = computed(() => codeLength(challenge.props));
const complete = computed(() => challenge.form.code.length === length.value);

function submit() {
    if (complete.value) {
        void challenge.submit();
    }
}
</script>

<template>
    <div
        v-if="sendsCodes && !challenge.props.challenge.sent"
        class="grid gap-4 text-center"
    >
        <p class="text-[13px] text-muted-ink">
            It's an extra step after your password, not a second factor.
        </p>
        <UButton block @click="challenge.send()">Send code</UButton>
    </div>

    <form
        v-else-if="challenge.props.factor === 'recovery'"
        class="grid gap-6"
        @submit.prevent="challenge.submit()"
    >
        <Field
            label="Recovery code"
            :description="`Dashes or not. ${challenge.props.authenticator.remaining ?? 0} left.`"
            :error="challenge.form.errors.code"
        >
            <UInput
                id="code"
                v-model="challenge.form.code"
                class="w-full font-mono tracking-wider"
                autocomplete="one-time-code"
                autocapitalize="none"
                :spellcheck="false"
                autofocus
                required
            />
        </Field>
        <ChallengeSubmitButton :challenge="challenge">
            Verify
        </ChallengeSubmitButton>
    </form>

    <form v-else class="grid gap-6" @submit.prevent="submit">
        <div class="grid gap-3">
            <!-- The heading above says where the code comes from, so the
            label is for screen readers (and tests) only. -->
            <label for="code" class="sr-only">
                {{
                    sendsCodes
                        ? 'Code from your email'
                        : 'Code from your authenticator app'
                }}
            </label>
            <CodeInput
                id="code"
                v-model="challenge.form.code"
                :length="length"
                :invalid="Boolean(challenge.form.errors.code)"
                :aria-describedby="
                    challenge.form.errors.code ? 'code-error' : undefined
                "
                autofocus
            />
            <InputError
                v-if="challenge.form.errors.code"
                id="code-error"
                class="justify-center text-center"
                :message="challenge.form.errors.code"
            />
        </div>

        <p v-if="sendsCodes" class="text-center text-[13px] text-muted-ink">
            Didn't get it?
            <button
                type="button"
                class="font-medium text-ink underline-offset-4 hover:underline"
                @click="challenge.send()"
            >
                Send a new code
            </button>
        </p>

        <ChallengeSubmitButton :challenge="challenge" :disabled="!complete">
            Verify
        </ChallengeSubmitButton>
    </form>
</template>
