<script setup lang="ts">
import { routes, type Answer } from '@entity/keyring/vue-headless';
import type { DropdownMenuItem } from '@nuxt/ui';
import type { ComponentPublicInstance } from 'vue';
import type { AuthenticatorRow } from '~/types/api';

/**
 * One sign-in method in the list: its name and what it is, and Manage:
 * rename it, ask for it first, remove it, or for recovery codes make a new
 * set. Removing the last second factor takes the password, which must
 * then be long enough on its own: Keyring answers 422 on `password`
 * without it, and the dialog asks.
 */
const { method, factors, signOutOthers, manageable } = defineProps<{
    method: AuthenticatorRow;
    /** The account's factors, for proving a change while it's frozen. */
    factors: string[];
    signOutOthers: boolean;
    /** False while the password has to change, which Keyring holds every other change for. */
    manageable: boolean;
}>();

const emit = defineEmits<{ changed: []; makeNewCodes: [] }>();

const { change } = useChanges();
const info = computed(() => factorInfo(method.factor));
const isRecovery = computed(() => method.factor === 'recovery');

const renaming = ref(false);
const name = ref(method.name);
const askingPassword = ref(false);
const password = ref('');
const passwordError = ref<string>();
const manageButton = useTemplateRef<ComponentPublicInstance>('manage');
// The password dialog opens once Remove's request answers.
const backToManage = returnFocusTo(() => manageButton.value?.$el);

const detail = computed(() => {
    if (isRecovery.value) {
        const left = `${plural(method.remaining ?? 0, 'code', 'codes')} left`;

        return method.replace
            ? `${left} · one has been used, so make a new set and save it`
            : left;
    }

    return [
        info.value.label,
        info.value.note,
        method.hint,
        `last used ${ago(method.lastUsedAt)}`,
    ]
        .filter(Boolean)
        .join(' · ');
});

const actions = computed<DropdownMenuItem[]>(() => [
    ...(isRecovery.value
        ? [{ label: 'Make new codes', onSelect: () => emit('makeNewCodes') }]
        : [
              { label: 'Rename', onSelect: () => (renaming.value = true) },
              ...(method.isDefault
                  ? []
                  : [
                        {
                            label: 'Use by default',
                            onSelect: () => void useByDefault(),
                        },
                    ]),
          ]),
    { label: 'Remove', onSelect: () => void remove() },
]);

async function rename() {
    renamed(
        await change(
            'PATCH',
            routes.authenticator(method.id),
            { name: name.value },
            {
                provable: {
                    change: {
                        action: 'rename',
                        target: method.id,
                        name: name.value,
                    },
                    factors,
                    retried: renamed,
                },
            },
        ),
    );
}

function renamed(answer: Answer) {
    if (answer.ok) {
        renaming.value = false;
        emit('changed');
    }
}

async function useByDefault() {
    if (
        (
            await change('PATCH', routes.authenticator(method.id), {
                default: true,
            })
        ).ok
    ) {
        emit('changed');
    }
}

/**
 * Removes it. Removing the last second factor takes the password: Keyring
 * answers 422 on `password` without one, or with one too short to stand
 * alone, which the dialog says beside the field.
 */
async function remove(withPassword?: string) {
    const body = {
        sign_out_others: signOutOthers,
        ...(withPassword === undefined ? {} : { password: withPassword }),
    };
    const isAboutPassword = (answer: Answer) =>
        !answer.ok && answer.errors.password !== undefined;
    const answer = await change(
        'DELETE',
        routes.authenticator(method.id),
        body,
        {
            handled: isAboutPassword,
            provable: {
                change: { action: 'remove', target: method.id },
                factors,
                retried: removed,
            },
        },
    );

    if (isAboutPassword(answer)) {
        askingPassword.value = true;
        passwordError.value =
            withPassword === undefined ? undefined : answer.errors.password;
    }

    removed(answer);
}

function removed(answer: Answer) {
    if (answer.ok) {
        askingPassword.value = false;
        passwordError.value = undefined;
        emit('changed');
    }
}
</script>

<template>
    <li class="flex items-center gap-3 px-4 py-3">
        <RowIcon :name="info.icon" />

        <div class="min-w-0 flex-1">
            <form v-if="renaming" class="flex gap-2" @submit.prevent="rename">
                <UInput
                    v-model="name"
                    autofocus
                    maxlength="64"
                    size="lg"
                    :aria-label="`New name for ${method.name}`"
                />
                <UButton size="lg" type="submit">Save</UButton>
            </form>
            <p v-else class="flex items-center gap-2 text-sm font-medium">
                <span class="truncate">{{ method.name }}</span>
                <UBadge
                    v-if="method.isDefault"
                    color="neutral"
                    variant="outline"
                >
                    Default
                </UBadge>
                <UBadge v-if="method.replace" color="neutral" variant="outline">
                    Make a new set
                </UBadge>
            </p>
            <p class="text-xs text-muted-ink">{{ detail }}</p>
        </div>

        <UDropdownMenu
            v-if="manageable"
            :items="actions"
            :modal="false"
            :content="{ align: 'end' }"
        >
            <UButton ref="manage" color="neutral" variant="soft" size="lg">
                Manage
            </UButton>
        </UDropdownMenu>

        <UModal
            v-model:open="askingPassword"
            :content="backToManage"
            title="Remove your last second factor?"
            description="You'll sign in with just your password, so it needs to be long enough on its own. Enter it to go on."
        >
            <template #body>
                <form
                    :id="`remove-${method.id}`"
                    @submit.prevent="remove(password)"
                >
                    <Field label="Password" :error="passwordError" announce>
                        <UInput
                            v-model="password"
                            type="password"
                            autocomplete="current-password"
                            autofocus
                            class="w-full"
                        />
                    </Field>
                </form>
            </template>
            <template #footer>
                <UButton
                    type="button"
                    color="neutral"
                    variant="outline"
                    @click="askingPassword = false"
                >
                    Cancel
                </UButton>
                <UButton
                    type="submit"
                    :form="`remove-${method.id}`"
                    color="neutral"
                    variant="outline"
                >
                    Remove
                </UButton>
            </template>
        </UModal>
    </li>
</template>
