<script setup lang="ts">
import { routes, type Answer } from '@entity/keyring/vue-headless';

/**
 * The second half of adding an authenticator app or email codes: show the
 * QR code (or say a code was sent), then confirm with a code.
 */
const { pending, signOutOthers } = defineProps<{
    pending: {
        factor: 'totp' | 'email-code';
        enrollment: Record<string, any>;
    } | null;
    signOutOthers: boolean;
}>();

const emit = defineEmits<{
    confirmed: [
        answer: Answer<{ recoveryCodes?: string[]; continue?: string }>,
    ];
    cancel: [];
}>();

const { change } = useChanges();
const code = ref('');
const processing = ref(false);

const isTotp = computed(() => pending?.factor === 'totp');
// Keyring says how long an emailed code is; authenticator apps show six digits.
const codeLength = computed(() =>
    isTotp.value ? 6 : Number(pending?.enrollment.length ?? 8),
);

async function confirm() {
    if (pending === null) {
        return;
    }

    processing.value = true;
    const answer = await change<{
        recoveryCodes?: string[];
        continue?: string;
    }>('POST', routes.confirmEnrollment(pending.factor), {
        code: code.value,
        sign_out_others: signOutOthers,
    });
    processing.value = false;

    if (answer.ok) {
        code.value = '';
        emit('confirmed', answer);
    }
}
</script>

<template>
    <UModal
        :open="pending !== null"
        :title="isTotp ? 'Add an authenticator app' : 'Add email codes'"
        :description="
            isTotp
                ? 'Scan the QR code with your authenticator app, then enter the code it shows.'
                : 'We emailed you a code. Enter it to finish. From then on, signing in asks for a code from your email after your password. That’s an extra step, not a second factor: add an authenticator app, a passkey or a security key for one.'
        "
        @update:open="(open) => open || emit('cancel')"
    >
        <template #body>
            <div class="grid gap-4">
                <div
                    v-if="isTotp && pending"
                    class="grid justify-items-center gap-3"
                >
                    <!-- The QR code is an SVG Keyring renders on the server. -->
                    <div
                        class="rounded-lg border border-hairline bg-white p-3"
                        v-html="pending.enrollment.qr"
                    />
                    <code
                        class="rounded-md bg-ground-2 px-2 py-1 font-mono text-xs break-all"
                        >{{ pending.enrollment.secret }}</code
                    >
                </div>

                <form
                    id="confirm-code"
                    class="grid gap-2"
                    @submit.prevent="confirm"
                >
                    <label
                        for="enroll-code"
                        class="text-[13px] leading-none text-ink/80"
                        >Code</label
                    >
                    <CodeInput
                        id="enroll-code"
                        v-model="code"
                        :length="codeLength"
                        class="mt-1"
                        autofocus
                    />
                </form>
            </div>
        </template>
        <template #footer>
            <UButton
                type="submit"
                form="confirm-code"
                :disabled="processing || code.length !== codeLength"
            >
                <Spinner v-if="processing" />
                Confirm
            </UButton>
        </template>
    </UModal>
</template>
