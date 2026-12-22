<script setup lang="ts">
import {
    createCredential,
    errorMessage,
    isAbort,
    isWebAuthn,
    routes,
    supportsWebAuthn,
    type Answer,
} from '@entity/keyring/vue-headless';
import type { DropdownMenuItem } from '@nuxt/ui';
import type { ComponentPublicInstance } from 'vue';
import type { AuthenticatorRow } from '~/types/api';

/**
 * The account's sign-in methods: the password with its change form, each
 * method with what can be done to it, and adding one. With a passkey,
 * security key or authenticator app, signing in takes two factors.
 *
 * Someone else being signed in is often why a method is added or removed,
 * so the change can end the other sessions with it: Keyring reads
 * `sign_out_others` on the request that confirms a new method or removes
 * one. While the password has to change, only its form is on offer:
 * Keyring refuses every other change until it has.
 */
const {
    authenticators,
    enrollable,
    hasSecondFactor,
    otherSessions,
    mustChangePassword,
} = defineProps<{
    authenticators: AuthenticatorRow[];
    enrollable: string[];
    /** Whether there's a second factor recovery codes could back up. */
    hasSecondFactor: boolean;
    /** How many other sessions the account has, to offer signing them out. */
    otherSessions: number;
    /** Held until the password changes, so its form stays open. */
    mustChangePassword: boolean;
}>();

const emit = defineEmits<{
    /** Something changed: the page's data is out of date. */
    changed: [];
    /** A method was added, with where Keyring says to carry on, if anywhere. */
    added: [continueTo: string | undefined];
}>();

type Enrollment = Record<string, any>;
type Added = { recoveryCodes?: string[]; continue?: string };

const { change, tell } = useChanges();
const webauthn = supportsWebAuthn();

const busy = ref(false);
const changingPassword = ref(false);
const signOutOthers = ref(false);
const passwordFor = ref<string | null>(null);
const pending = ref<{
    factor: 'totp' | 'email-code';
    enrollment: Enrollment;
} | null>(null);
const recovery = ref<{
    codes: string[];
    /** New codes, which replace the old ones only once saved. */
    enrollment?: Enrollment;
    /** Where to carry on once they're saved. */
    continueTo?: string;
} | null>(null);

const addButton = useTemplateRef<ComponentPublicInstance>('add');
// The dialogs below open from a menu (Add's, or the codes' Make new codes)
// and give focus back to Add, each through its UModal's `content`.
const backToAdd = returnFocusTo(() => addButton.value?.$el);

const alsoSignOut = computed(() => signOutOthers.value && otherSessions > 0);
const factors = computed(() => authenticators.map((method) => method.factor));
const showPasswordForm = computed(
    () => mustChangePassword || changingPassword.value,
);

const addable = computed<DropdownMenuItem[][]>(() => {
    const methods = enrollable
        .filter((factor) => factor !== 'recovery')
        .filter(
            (factor) =>
                webauthn || (factor !== 'passkey' && factor !== 'security-key'),
        )
        .map((factor) => ({
            label: factorInfo(factor).label,
            description: factorInfo(factor).note,
            icon: factorInfo(factor).icon,
            onSelect: () => void add(factor),
        }));

    // Codes back up a second factor, so they're only on offer once there is
    // one. A set that exists is replaced from its own row.
    const codes =
        enrollable.includes('recovery') &&
        hasSecondFactor &&
        !factors.value.includes('recovery')
            ? [
                  [
                      {
                          label: 'Recovery codes',
                          icon: 'i-lucide-life-buoy',
                          onSelect: () => void add('recovery'),
                      },
                  ],
              ]
            : [];

    return [methods, ...codes];
});

/**
 * Begins adding a method, then finishes it here (a key's ceremony) or in
 * its dialog (a code, recovery codes). Until the account has a second
 * factor it has had for a week, beginning takes the current password:
 * Keyring answers 422 on `password` without it, so it's asked for then,
 * and the method begins again with it. A wrong one is told like any other
 * refusal, and asked for again.
 */
async function add(factor: string, password?: string) {
    busy.value = true;
    const begun = await call<{ enrollment: Enrollment }>(
        'POST',
        routes.enroll(factor),
        password === undefined ? {} : { password },
    );
    const needsPassword = !begun.ok && begun.errors.password !== undefined;

    passwordFor.value = needsPassword ? factor : null;

    if (!begun.ok) {
        if (!needsPassword || password !== undefined) {
            tell(begun);
        }
    } else if (isWebAuthn(begun.data.enrollment)) {
        await finishWithKey(factor, begun.data.enrollment);
    } else if (factor === 'recovery') {
        recovery.value = {
            codes: begun.data.enrollment.codes,
            enrollment: begun.data.enrollment,
        };
    } else {
        pending.value = {
            factor: factor as 'totp' | 'email-code',
            enrollment: begun.data.enrollment,
        };
    }

    busy.value = false;
    await nextTick();

    // Add is disabled while busy, so a dialog that closed meanwhile (the
    // password, before a key's ceremony) couldn't give focus back to it.
    if (document.activeElement === document.body) {
        addButton.value?.$el.focus();
    }
}

/** The browser's ceremony for a passkey or security key, then confirming it. */
async function finishWithKey(factor: string, enrollment: Enrollment) {
    let credential: Record<string, any>;

    try {
        credential = await createCredential(enrollment.options);
    } catch (error) {
        if (!isAbort(error)) {
            useToast().add({ title: errorMessage(error), color: 'error' });
        }

        return;
    }

    const confirmed = await change<Added>(
        'POST',
        routes.confirmEnrollment(factor),
        { credential, sign_out_others: alsoSignOut.value },
    );

    if (confirmed.ok) {
        showCodesOrCarryOn(confirmed.data);
    }
}

// A first second factor comes with recovery codes, which are shown before
// anything else. Someone sent here on their way somewhere carries on there.
function showCodesOrCarryOn(added: Added) {
    if (added.recoveryCodes !== undefined) {
        recovery.value = {
            codes: added.recoveryCodes,
            continueTo: added.continue,
        };
    } else {
        emit('added', added.continue);
    }
}

function codeConfirmed(answer: Answer<Added>) {
    pending.value = null;
    showCodesOrCarryOn(answer.data);
}

function codesClosed(continueTo: string | undefined) {
    const carryOn = continueTo ?? recovery.value?.continueTo;
    recovery.value = null;
    emit('added', carryOn);
}
</script>

<template>
    <InsetCard aria-labelledby="sign-in-methods">
        <InsetCardHeader>
            <div>
                <InsetCardTitle id="sign-in-methods">
                    Sign-in methods
                </InsetCardTitle>
                <InsetCardDescription>
                    Everything you can use to sign in. With a passkey, security
                    key or authenticator app set up, signing in takes two
                    factors. An emailed code adds a step, but it isn't a second
                    factor.
                </InsetCardDescription>
            </div>

            <UDropdownMenu
                v-if="!mustChangePassword"
                :items="addable"
                :modal="false"
                :content="{ align: 'end' }"
            >
                <UButton
                    ref="add"
                    color="neutral"
                    variant="outline"
                    size="lg"
                    class="shrink-0 self-start"
                    :disabled="busy"
                >
                    <Spinner v-if="busy" />
                    <UIcon
                        v-else
                        name="i-lucide-plus"
                        class="size-4"
                        aria-hidden="true"
                    />
                    Add
                </UButton>
            </UDropdownMenu>
        </InsetCardHeader>

        <InsetCardList aria-label="Sign-in methods">
            <li class="px-4 py-3">
                <div class="flex items-center gap-3">
                    <RowIcon name="i-lucide-key-round" />
                    <div class="flex-1">
                        <p class="text-sm font-medium">Password</p>
                        <p class="text-xs text-muted-ink">
                            What you sign in with first
                        </p>
                    </div>
                    <UButton
                        v-if="!mustChangePassword"
                        color="neutral"
                        variant="soft"
                        size="lg"
                        :aria-expanded="showPasswordForm"
                        aria-controls="change-password"
                        @click="changingPassword = !changingPassword"
                    >
                        Change
                    </UButton>
                </div>

                <div
                    v-if="showPasswordForm"
                    id="change-password"
                    class="mt-4 max-w-sm sm:pl-11"
                >
                    <ChangePasswordForm
                        :cancellable="!mustChangePassword"
                        @changed="
                            changingPassword = false;
                            emit('changed');
                        "
                        @cancel="changingPassword = false"
                    />
                </div>
            </li>

            <SignInMethod
                v-for="method in authenticators"
                :key="method.id"
                :method="method"
                :factors="factors"
                :sign-out-others="alsoSignOut"
                :manageable="!mustChangePassword"
                @changed="emit('changed')"
                @make-new-codes="add('recovery')"
            />
        </InsetCardList>

        <div
            v-if="otherSessions > 0 && !mustChangePassword"
            class="px-3 pt-1.5 pb-2"
        >
            <UCheckbox
                v-model="signOutOthers"
                label="Sign out my other sessions when I add or remove a method"
            />
        </div>

        <PasswordToAddDialog
            :content="backToAdd"
            :factor="passwordFor"
            @submit="(factor, password) => add(factor, password)"
            @cancel="passwordFor = null"
        />

        <ConfirmCodeDialog
            :content="backToAdd"
            :pending="pending"
            :sign-out-others="alsoSignOut"
            @confirmed="codeConfirmed"
            @cancel="pending = null"
        />

        <RecoveryCodesDialog
            :content="backToAdd"
            :recovery="recovery"
            :sign-out-others="alsoSignOut"
            @close="codesClosed"
        />
    </InsetCard>
</template>
