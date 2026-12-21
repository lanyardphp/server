<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { PersonPage } from '~/types/api';

/**
 * Offboarding, with a reason the audit log keeps: they can't sign in, and
 * lose every session, token, group, app, consent, admin role and waiting
 * request. Asked again for someone who can't sign in, it finishes what a
 * failure left.
 */
const { person } = defineProps<{ person: PersonPage['person'] }>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const open = ref(false);
const form = useForm({ reason: '' }, { navigate: go });

async function offboard() {
    const answer = await form.post(
        `/api/admin/people/${encodeURIComponent(person.id)}/offboard`,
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
        :aria-label="`Offboard ${person.name}`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line px-5 py-4"
    >
        <div class="flex max-w-[52ch] flex-col gap-1">
            <h2 class="text-[17px]">Offboard {{ person.name }}</h2>
            <p v-if="person.disabledAt" class="text-[13.5px] text-muted-ink">
                They can’t sign in already. If offboarding them stopped part
                way, offboarding them again takes what’s left.
            </p>
            <p v-else class="text-[13.5px] text-muted-ink">
                For someone who has left: they can’t sign in, and lose
                everything they were given here.
            </p>
        </div>
        <UModal
            v-model:open="open"
            :title="`Offboard ${person.name}?`"
            description="They can’t sign in from now on, and are signed out everywhere, of every app too. They leave every group, lose every app given to them, what they allowed apps and any admin role, and their waiting requests are declined. Letting them sign in again gives none of it back."
        >
            <UButton color="neutral" variant="outline">Offboard…</UButton>
            <template #body>
                <form class="flex flex-col gap-4" @submit.prevent="offboard">
                    <div class="grid gap-2">
                        <label
                            for="offboard-reason"
                            class="text-[13px] leading-none font-medium text-ink/80"
                        >
                            Reason
                        </label>
                        <UInput
                            id="offboard-reason"
                            v-model="form.reason"
                            name="reason"
                            required
                            maxlength="500"
                            autocomplete="off"
                            :aria-invalid="
                                form.errors.reason ? true : undefined
                            "
                            :aria-describedby="
                                form.errors.reason
                                    ? 'offboard-reason-hint offboard-reason-error'
                                    : 'offboard-reason-hint'
                            "
                        />
                        <p
                            id="offboard-reason-hint"
                            class="text-[13px] text-muted-ink"
                        >
                            Kept in the audit log.
                        </p>
                        <InputError
                            v-if="form.errors.reason"
                            id="offboard-reason-error"
                            :message="form.errors.reason"
                        />
                    </div>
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
                            Offboard {{ person.name }}
                        </UButton>
                    </div>
                </form>
            </template>
        </UModal>
    </section>
</template>
