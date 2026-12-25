<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { AppDetail, ShownSecret } from '~/types/api';

/**
 * The app's client ID, how its secret stands and its addresses. "Make a
 * new secret…" asks how long the one it replaces keeps working; the new
 * one is shown once, on the app's page (showSecretOnce()).
 */
const { app, canRotate } = defineProps<{
    app: AppDetail;
    canRotate: boolean;
}>();

const open = ref(false);
const form = useForm({ keep_previous_for: '' }, { navigate: go });

async function makeSecret() {
    const answer = await form.post(`/api${appPath(app.id)}/secret`);

    if (answer.ok) {
        open.value = false;
        showSecretOnce(answer.data as ShownSecret);
    }
}
</script>

<template>
    <AppCard title="Credentials">
        <dl>
            <AppRow term="Client ID">
                <span class="flex flex-wrap items-center gap-2">
                    <span
                        class="font-mono text-[12.5px] wrap-anywhere text-ink"
                    >
                        {{ app.id }}
                    </span>
                    <CopyButton :value="app.id" label="client ID" />
                </span>
            </AppRow>
            <AppRow term="Client secret">
                <span
                    v-if="app.confidential"
                    class="flex flex-col items-start gap-2"
                >
                    <span>
                        Shown once, when it was made. {{ app.name }} has it;
                        Lanyard keeps only a hash.
                        <template v-if="app.previousSecretUntil">
                            The one before it works until
                            {{ dateTime(app.previousSecretUntil) }}.
                        </template>
                    </span>
                    <UModal
                        v-if="canRotate"
                        v-model:open="open"
                        :title="`Make a new secret for ${app.name}?`"
                        :description="`The new secret is shown once, on the next page. ${app.name} needs it before the current one stops working.`"
                    >
                        <UButton color="neutral" variant="outline" size="sm">
                            Make a new secret…
                        </UButton>
                        <template #body>
                            <form
                                class="flex flex-col gap-5"
                                @submit.prevent="makeSecret"
                            >
                                <div class="grid gap-2">
                                    <FieldLabel for="keep_previous_for">
                                        The current secret
                                    </FieldLabel>
                                    <NativeSelect
                                        id="keep_previous_for"
                                        autofocus
                                        v-model="form.keep_previous_for"
                                        name="keep_previous_for"
                                        required
                                        :aria-invalid="
                                            form.errors.keep_previous_for
                                                ? true
                                                : undefined
                                        "
                                        :aria-describedby="
                                            form.errors.keep_previous_for
                                                ? 'keep_previous_for-error'
                                                : undefined
                                        "
                                    >
                                        <option value="" disabled>
                                            Choose when it stops
                                        </option>
                                        <option value="0">
                                            Stops working now
                                        </option>
                                        <option value="1">
                                            Keeps working for 1 hour
                                        </option>
                                        <option value="24">
                                            Keeps working for 24 hours
                                        </option>
                                        <option value="168">
                                            Keeps working for 7 days
                                        </option>
                                    </NativeSelect>
                                    <InputError
                                        v-if="
                                            form.errors.keep_previous_for ??
                                            form.errors.secret
                                        "
                                        id="keep_previous_for-error"
                                        role="alert"
                                        :message="
                                            form.errors.keep_previous_for ??
                                            form.errors.secret
                                        "
                                    />
                                </div>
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
                                        :disabled="form.processing"
                                    >
                                        Make a new secret
                                    </UButton>
                                </div>
                            </form>
                        </template>
                    </UModal>
                </span>
                <template v-else>None: it signs people in with PKCE.</template>
            </AppRow>
            <AppRow term="Redirect URIs">
                <span
                    v-if="app.redirectUris.length"
                    class="flex flex-col gap-1 font-mono text-[12.5px] wrap-anywhere"
                >
                    <span v-for="uri in app.redirectUris" :key="uri">{{
                        uri
                    }}</span>
                </span>
                <template v-else>None</template>
            </AppRow>
            <AppRow term="After logout">
                <span
                    v-if="app.postLogoutRedirectUris.length"
                    class="flex flex-col gap-1 font-mono text-[12.5px] wrap-anywhere"
                >
                    <span
                        v-for="uri in app.postLogoutRedirectUris"
                        :key="uri"
                        >{{ uri }}</span
                    >
                </span>
                <template v-else>None</template>
            </AppRow>
        </dl>
    </AppCard>
</template>
