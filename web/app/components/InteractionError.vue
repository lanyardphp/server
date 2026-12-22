<script setup lang="ts">
/**
 * Lanyard's error page: why a request was refused (a logout request it
 * couldn't check, too many fetches of a metadata document), or that one of
 * its pages has expired, with the way to the start page. In place of a
 * page whose answer no longer counts, it takes focus (InteractionLayout).
 */
const {
    tenant,
    reason,
    takeFocus = false,
} = defineProps<{ tenant: string; reason: string; takeFocus?: boolean }>();
</script>

<template>
    <InteractionLayout
        :tenant="tenant"
        title="That didn’t work"
        :take-focus="takeFocus"
    >
        <template #lead>
            <p>{{ reason }}</p>
        </template>

        <ActionLink to="/">Go to {{ tenant }}</ActionLink>
    </InteractionLayout>
</template>
