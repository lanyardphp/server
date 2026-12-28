<script setup lang="ts">
import type { Invitation } from '~/types/api';

/**
 * An invitation link, shown this once: the server sent it with the answer
 * that made it, kept none of it and told the browser to store none of it.
 * "Done", or reloading, shows People without it.
 */
const { invitation } = defineProps<{ invitation: Invitation }>();
const emit = defineEmits<{ done: [] }>();

useHead({ title: () => `An invitation for ${invitation.email}` });
</script>

<template>
    <ConsoleHeading :title="`An invitation for ${invitation.email}`">
        Send them this link. It lets this address alone make an account, for
        {{ invitation.days }} days, and the address is verified as they do.
        Nothing is emailed, and the link isn’t shown again. It can’t be
        withdrawn: if they shouldn’t join after all, offboard the account they
        make.
    </ConsoleHeading>

    <section
        aria-label="Invitation link"
        class="flex max-w-[760px] flex-wrap items-center gap-2 rounded-card border border-line bg-paper px-5 py-3"
    >
        <span class="font-mono text-[12.5px] wrap-anywhere text-ink">{{
            invitation.link
        }}</span>
        <CopyButton :value="invitation.link" label="invitation link" />
    </section>

    <UButton to="/admin/people" class="self-start" @click="emit('done')">
        Done
    </UButton>
</template>
