<script setup lang="ts">
import type { KeysPage, SigningKeyState } from '~/types/api';

definePageMeta({ layout: 'admin' });
useHead({ title: 'Signing keys' });

/**
 * The console's signing keys: every key in the JWKS with its state. An
 * owner rotates them and revokes a retired one; the current and next keys
 * are revoked from the terminal.
 */
const { data: page, refused, reload } = await useConsolePage<KeysPage>();
const { change } = useChanges();

const STATES: Record<SigningKeyState, string> = {
    current: 'Current',
    next: 'Next',
    retired: 'Retired',
};

const current = computed(() =>
    page.value?.keys.find((key) => key.state === 'current'),
);
const next = computed(() =>
    page.value?.keys.find((key) => key.state === 'next'),
);

// Open until the rotation is answered: the page stays the same, so nothing
// else would close it.
const rotating = ref(false);
const sending = ref(false);
const revoking = ref<string | null>(null);

async function rotate() {
    sending.value = true;
    await change('POST', '/api/admin/keys/rotate');
    sending.value = false;
    rotating.value = false;
    await reload();
}

/** Revoking wants a verification from the last five minutes: the confirm page first, then back here. */
async function revoke(kid: string) {
    sending.value = true;
    const answer = await change(
        'POST',
        `/api/admin/keys/${encodeURIComponent(kid)}/revoke`,
    );
    sending.value = false;

    if (answer.ok) {
        revoking.value = null;
        await reload();
    }
}
</script>

<template>
    <ConsoleRefused v-if="refused" :status="refused" />
    <template v-else-if="page">
        <div class="flex flex-wrap items-end justify-between gap-4">
            <ConsoleHeading title="Signing keys">
                The current key signs ID and logout tokens. The next one is
                published already, so apps have it before it takes over. Retired
                keys stay published while tokens they signed may still come
                back. Or from the terminal:
                <InlineCode>php artisan lanyard:keys:rotate</InlineCode>
            </ConsoleHeading>
            <UModal
                v-if="page.canManage"
                v-model:open="rotating"
                title="Rotate the signing keys?"
            >
                <UButton>Rotate keys…</UButton>
                <template #description>
                    <template v-if="next">
                        The next key,
                        <InlineCode class="wrap-anywhere">{{
                            next.kid
                        }}</InlineCode
                        >, signs from now on.
                    </template>
                    <template v-else>A new key signs from now on.</template>
                    <template v-if="current">
                        The current key,
                        <InlineCode class="wrap-anywhere">{{
                            current.kid
                        }}</InlineCode
                        >, is retired and stays published, so tokens it signed
                        are still accepted.
                    </template>
                    A new next key is published.
                </template>
                <template #footer>
                    <UButton
                        color="neutral"
                        variant="outline"
                        @click="rotating = false"
                    >
                        Cancel
                    </UButton>
                    <UButton :disabled="sending" @click="rotate">
                        Rotate keys
                    </UButton>
                </template>
            </UModal>
        </div>

        <p
            v-if="page.keys.length === 0"
            class="rounded-card border border-line bg-paper px-5 py-8 text-center text-sm text-soft"
        >
            No signing keys yet. Rotating makes the first two.
        </p>
        <DataTable v-else label="Signing keys">
            <thead>
                <tr>
                    <th>Key ID</th>
                    <th>State</th>
                    <th>Retired</th>
                    <th v-if="page.canManage">
                        <span class="sr-only">Revoke</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="key in page.keys" :key="key.kid">
                    <td class="font-mono text-[12.5px] break-all text-ink">
                        {{ key.kid }}
                    </td>
                    <td>
                        <UBadge v-if="key.state === 'current'">
                            {{ STATES[key.state] }}
                        </UBadge>
                        <UBadge v-else color="neutral" variant="outline">
                            {{ STATES[key.state] }}
                        </UBadge>
                    </td>
                    <td class="whitespace-nowrap">
                        {{
                            key.retiredAt ? when(key.retiredAt) : 'Not retired'
                        }}
                    </td>
                    <td v-if="page.canManage" class="text-right">
                        <UModal
                            v-if="key.state === 'retired'"
                            :open="revoking === key.kid"
                            title="Revoke this key?"
                            @update:open="revoking = $event ? key.kid : null"
                        >
                            <UButton
                                color="neutral"
                                variant="outline"
                                :aria-label="`Revoke key ${key.kid}`"
                            >
                                Revoke…
                            </UButton>
                            <template #description>
                                <InlineCode class="wrap-anywhere">{{
                                    key.kid
                                }}</InlineCode>
                                leaves the JWKS at once: apps stop accepting
                                tokens it signed, and an ID token it signed is
                                no longer taken as a logout hint here. Revoke a
                                key that may have leaked; otherwise it goes on
                                its own once nothing it signed can come back.
                            </template>
                            <template #footer>
                                <UButton
                                    color="neutral"
                                    variant="outline"
                                    @click="revoking = null"
                                >
                                    Cancel
                                </UButton>
                                <UButton
                                    color="neutral"
                                    variant="outline"
                                    :disabled="sending"
                                    @click="revoke(key.kid)"
                                >
                                    Revoke key
                                </UButton>
                            </template>
                        </UModal>
                    </td>
                </tr>
            </tbody>
        </DataTable>

        <p
            v-if="page.canManage"
            class="max-w-[70ch] text-[13.5px] text-muted-ink"
        >
            A current or next key that may have leaked is revoked from the
            terminal: <InlineCode>php artisan lanyard:keys:revoke</InlineCode>
        </p>
    </template>
</template>
