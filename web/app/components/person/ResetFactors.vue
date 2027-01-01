<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { PersonPage } from '~/types/api';

/**
 * Resetting someone's sign-in methods, with a reason the audit log keeps,
 * for someone who lost their second factor: every one but the password
 * goes, they're signed out everywhere, and their next sign in asks them
 * to add a second factor. Whoever has the password can, so the dialog
 * asks the admin to check who is asking first.
 */
const { person } = defineProps<{ person: PersonPage['person'] }>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const open = ref(false);
const form = useForm({ reason: '' }, { navigate: go });

async function reset() {
    const answer = await form.post(
        `/api/admin/people/${encodeURIComponent(person.id)}/factors/reset`,
    );

    if (answer.ok) {
        open.value = false;
        form.reset();
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <section
        :aria-label="`Reset ${person.name}’s sign-in methods`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line px-5 py-4"
    >
        <div class="flex max-w-[52ch] flex-col gap-1">
            <h2 class="text-[17px]">Reset sign-in methods</h2>
            <p class="text-[13.5px] text-muted-ink">
                For someone who lost their second factor: every way they sign in
                but their password goes, and they’re asked to add a new second
                factor when they next sign in.
            </p>
        </div>
        <UModal
            v-model:open="open"
            :title="`Reset ${person.name}’s sign-in methods?`"
            description="Their passkeys, security keys, authenticator app, emailed codes and recovery codes are removed, and they’re signed out everywhere, of every app too. Their password stays: with it they sign in and are asked to add a second factor, and they may have to choose a new password. Whoever has the password can do that, so check it’s them asking first, outside this app."
        >
            <UButton color="neutral" variant="outline"
                >Reset sign-in methods…</UButton
            >
            <template #body>
                <form class="flex flex-col gap-4" @submit.prevent="reset">
                    <Field
                        label="Reason"
                        description="Kept in the audit log."
                        :error="form.errors.reason"
                        announce
                    >
                        <UInput
                            id="reset-factors-reason"
                            autofocus
                            v-model="form.reason"
                            name="reason"
                            required
                            maxlength="500"
                            autocomplete="off"
                            class="w-full"
                        />
                    </Field>
                    <FormError :error="form.error" />
                    <div class="flex justify-end gap-2">
                        <UButton
                            color="neutral"
                            variant="outline"
                            @click="open = false"
                        >
                            Cancel
                        </UButton>
                        <UButton
                            type="submit"
                            color="neutral"
                            variant="outline"
                            :disabled="form.processing"
                        >
                            Reset sign-in methods
                        </UButton>
                    </div>
                </form>
            </template>
        </UModal>
    </section>
</template>
