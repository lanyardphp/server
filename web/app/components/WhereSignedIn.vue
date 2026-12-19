<script setup lang="ts">
import { routes, type Session } from '@entity/keyring/vue-headless';
import type { DeviceRow } from '~/types/api';

/**
 * Where the account is signed in: its devices (browsers that signed in;
 * signing one out ends every session on it) and the sessions on them
 * (each sign in), straight from Keyring's registry. "Sign out everywhere
 * else" ends every session but this one, stops trusting the other devices
 * and cancels a pending email change. Each change goes through a recent
 * check when Keyring asks for one (423), and the list is asked for again
 * after it: a session's handle changes when it moves to a new record.
 */
const { devices, sessions } = defineProps<{
    devices: DeviceRow[];
    sessions: Session[];
}>();

const emit = defineEmits<{ changed: [] }>();

const { change } = useChanges();
const signingOut = ref(false);
const ending = ref<string | null>(null);

// Other devices stay listed once their sessions end. Only one that's still
// signed in, or trusted, has anything left to sign out.
const elsewhere = computed(
    () =>
        sessions.some((session) => !session.current) ||
        devices.some(
            (device) =>
                !device.current && (device.sessions > 0 || device.trusted),
        ),
);
const locations = computed(
    () => new Map(devices.map((device) => [device.id, device.location])),
);

async function signOutEverywhereElse() {
    signingOut.value = true;
    const answer = await change('DELETE', routes.sessions());
    signingOut.value = false;

    if (answer.ok) {
        emit('changed');
    }
}

async function signOutDevice(device: DeviceRow) {
    if (
        (
            await change(
                'DELETE',
                `/api/user/devices/${encodeURIComponent(device.id)}`,
            )
        ).ok
    ) {
        emit('changed');
    }
}

/**
 * Ending this session is signing out, so there's no page left to show a
 * message on: the sign-in page loads in full. A handle from a list that's
 * been open a while (404) means that session ended or moved on, which
 * the list asked for again shows.
 */
async function end(session: Session) {
    ending.value = session.id;
    const answer = await change(
        'DELETE',
        routes.session(session.id),
        {},
        {
            quiet: session.current,
            handled: (refused) => refused.error?.status === 404,
        },
    );
    ending.value = null;

    if (answer.ok && session.current) {
        await navigateTo('/login', { external: true });
    } else if (answer.ok || answer.error?.status === 404) {
        emit('changed');
    }
}

function about(...parts: (string | null)[]): string {
    return parts.filter(Boolean).join(' · ');
}
</script>

<template>
    <InsetCard aria-labelledby="signed-in">
        <InsetCardHeader>
            <div>
                <InsetCardTitle id="signed-in"
                    >Where you’re signed in</InsetCardTitle
                >
                <InsetCardDescription>
                    {{
                        elsewhere
                            ? 'If you see something you don’t recognise, sign out everywhere else and change your password.'
                            : 'Only here, in this browser.'
                    }}
                </InsetCardDescription>
            </div>

            <UButton
                v-if="elsewhere"
                color="neutral"
                variant="outline"
                size="lg"
                class="shrink-0 self-start"
                :disabled="signingOut"
                @click="signOutEverywhereElse"
            >
                <Spinner v-if="signingOut" />
                <UIcon
                    v-else
                    name="i-lucide-log-out"
                    class="size-4"
                    aria-hidden="true"
                />
                Sign out everywhere else
            </UButton>
        </InsetCardHeader>

        <div class="flex flex-col gap-1">
            <div class="px-3 pt-2 pb-1">
                <InsetCardTitle as="h3">Devices</InsetCardTitle>
                <InsetCardDescription>
                    Browsers that have signed in. Signing one out ends every
                    session on it.
                </InsetCardDescription>
            </div>

            <InsetCardList>
                <li
                    v-for="device in devices"
                    :key="device.id"
                    class="flex items-center gap-3 px-4 py-3"
                >
                    <RowIcon name="i-lucide-laptop" />
                    <div class="min-w-0 flex-1">
                        <p
                            class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium"
                        >
                            <span class="truncate">{{
                                device.name ?? device.description
                            }}</span>
                            <UBadge v-if="device.current">This device</UBadge>
                            <UBadge v-if="device.trusted">Trusted</UBadge>
                        </p>
                        <p class="text-xs text-muted-ink">
                            {{
                                about(
                                    place(device.location),
                                    device.ip,
                                    `active ${ago(device.lastActiveAt)}`,
                                )
                            }}
                        </p>
                    </div>
                    <UButton
                        v-if="!device.current"
                        color="neutral"
                        variant="soft"
                        size="lg"
                        @click="signOutDevice(device)"
                    >
                        Sign out
                    </UButton>
                </li>
            </InsetCardList>
        </div>

        <div class="flex flex-col gap-1">
            <div class="px-3 pt-2 pb-1">
                <InsetCardTitle as="h3">Sessions</InsetCardTitle>
                <InsetCardDescription>
                    Each time your account is signed in. A session ends after
                    two hours unused, or 14 days away with “Remember me”, and 30
                    days after it signed in.
                </InsetCardDescription>
            </div>

            <InsetCardList>
                <li
                    v-for="session in sessions"
                    :key="session.id"
                    class="flex items-center gap-3 px-4 py-3"
                >
                    <RowIcon name="i-lucide-monitor-smartphone" />
                    <div class="min-w-0 flex-1">
                        <p
                            class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium"
                        >
                            <span class="truncate">{{
                                session.name ?? 'Unknown browser'
                            }}</span>
                            <UBadge v-if="session.current">This session</UBadge>
                            <UBadge
                                v-if="session.remembered"
                                color="neutral"
                                variant="outline"
                            >
                                Remembered
                            </UBadge>
                        </p>
                        <p class="text-xs text-muted-ink">
                            {{
                                about(
                                    place(
                                        session.device
                                            ? locations.get(session.device)
                                            : null,
                                    ),
                                    session.ip,
                                    `signed in ${ago(session.signedInAt)}`,
                                    `active ${ago(session.lastActiveAt)}`,
                                )
                            }}
                        </p>
                    </div>
                    <UButton
                        color="neutral"
                        variant="soft"
                        size="lg"
                        :disabled="ending !== null"
                        @click="end(session)"
                    >
                        <Spinner v-if="ending === session.id" />
                        {{ session.current ? 'Sign out' : 'End session' }}
                    </UButton>
                </li>
            </InsetCardList>
        </div>
    </InsetCard>
</template>
