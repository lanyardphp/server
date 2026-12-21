<script setup lang="ts">
/**
 * Deleting the account, behind a dialog that says what goes with it. It
 * takes a recent check, which the confirm page asks for first when it's
 * been a while. Afterwards the start page loads in full, so nothing of the
 * account stays in memory.
 */
const open = ref(false);
const deleting = ref(false);

async function deleteAccount() {
    deleting.value = true;
    const answer = await call('DELETE', '/api/settings/profile');
    deleting.value = false;

    if (answer.ok) {
        await navigateTo('/', { external: true });
    }
}
</script>

<template>
    <InsetCard aria-labelledby="delete-account">
        <InsetCardHeader>
            <div>
                <InsetCardTitle id="delete-account"
                    >Delete account</InsetCardTitle
                >
                <InsetCardDescription>
                    Delete your account and all of its resources
                </InsetCardDescription>
            </div>
        </InsetCardHeader>
        <InsetCardBody
            class="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
            <p class="text-sm text-muted-ink">
                Please proceed with caution, this cannot be undone.
            </p>

            <UModal
                v-model:open="open"
                title="Are you sure you want to delete your account?"
                description="Once your account is deleted, all of its resources and data will also be permanently deleted. If it's been a while since you signed in, we'll ask you to confirm it's you first."
            >
                <UButton
                    color="neutral"
                    variant="outline"
                    class="shrink-0 self-start sm:self-auto"
                    data-test="delete-user-button"
                >
                    Delete account
                </UButton>
                <template #footer>
                    <UButton
                        color="neutral"
                        variant="outline"
                        @click="open = false"
                    >
                        Cancel
                    </UButton>
                    <UButton
                        color="neutral"
                        variant="outline"
                        :disabled="deleting"
                        data-test="confirm-delete-user-button"
                        @click="deleteAccount"
                    >
                        Delete account
                    </UButton>
                </template>
            </UModal>
        </InsetCardBody>
    </InsetCard>
</template>
