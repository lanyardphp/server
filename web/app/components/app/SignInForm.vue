<script setup lang="ts">
import { useForm } from '@entity/keyring/vue-headless';
import type { AppPage } from '~/types/api';

/**
 * The app's sign-in settings an app admin changes: its minimum level,
 * applied now if asked while it has one of its own, and for an app an
 * operator registered where the launcher opens it, refresh tokens and, for
 * those who may, whether people are asked to consent. It sends the
 * settings as it loaded them too, so saving changes only what this admin
 * changed.
 */
const { page } = defineProps<{ page: AppPage }>();
const emit = defineEmits<{ changed: [] }>();

const { tell } = useChanges();
const loaded = {
    min_acr: page.app.minAcr ?? '',
    initiate_login_uri: page.app.initiateLoginUri ?? '',
    refresh_tokens: page.app.refreshTokens,
    third_party: !page.app.firstParty,
};
const form = useForm({ ...loaded, apply_now: false, loaded }, { navigate: go });

async function save() {
    if (form.min_acr === '') {
        form.apply_now = false;
    }

    const answer = await form.patch(`/api${appPath(page.app.id)}/settings`);

    if (answer.ok) {
        tell(answer);
        emit('changed');
    }
}
</script>

<template>
    <AppCard title="Sign-in">
        <form
            class="flex flex-col gap-5 border-t border-hairline px-5 py-4"
            @submit.prevent="save"
        >
            <div class="grid gap-2">
                <FieldLabel for="min_acr">Minimum level</FieldLabel>
                <NativeSelect
                    id="min_acr"
                    v-model="form.min_acr"
                    name="min_acr"
                    class="sm:max-w-xs"
                    :aria-invalid="form.errors.min_acr ? true : undefined"
                    :aria-describedby="
                        form.errors.min_acr ? 'min_acr-error' : undefined
                    "
                >
                    <option value="">None of its own</option>
                    <option
                        v-for="level in page.levels"
                        :key="level"
                        :value="level"
                    >
                        {{ level }}
                    </option>
                </NativeSelect>
                <InputError
                    v-if="form.errors.min_acr"
                    id="min_acr-error"
                    :message="form.errors.min_acr"
                />
            </div>
            <CheckboxField
                v-if="form.min_acr !== ''"
                v-model="form.apply_now"
                name="apply_now"
                label="Apply now"
            >
                Signs everyone out of {{ page.app.name }}, so each signs in
                again at this level. Otherwise it applies at their next sign-in.
            </CheckboxField>
            <template v-if="!page.app.metadataDocument">
                <Field
                    label="Launcher link"
                    description="Where people's apps page opens it, on the origin of one of its redirect URIs. Empty leaves it out."
                    :error="form.errors.initiate_login_uri"
                >
                    <UInput
                        v-model="form.initiate_login_uri"
                        name="initiate_login_uri"
                        type="url"
                        class="w-full"
                    />
                </Field>
                <CheckboxField
                    v-model="form.refresh_tokens"
                    name="refresh_tokens"
                    label="Refresh tokens"
                >
                    One with each sign-in, each working once; none outlives the
                    person's session here.
                </CheckboxField>
                <CheckboxField
                    v-if="page.can.makeFirstParty"
                    v-model="form.third_party"
                    name="third_party"
                    label="Ask people to consent"
                >
                    Each person consents before it gets anything, as for an app
                    another organisation runs.
                </CheckboxField>
            </template>
            <InputError
                v-if="
                    form.errors.stream ??
                    form.errors.refresh_tokens ??
                    form.errors.first_party
                "
                :message="
                    form.errors.stream ??
                    form.errors.refresh_tokens ??
                    form.errors.first_party
                "
            />
            <FormError :error="form.error" />
            <UButton
                type="submit"
                :disabled="form.processing"
                class="self-start"
            >
                Save
            </UButton>
        </form>
    </AppCard>
</template>
