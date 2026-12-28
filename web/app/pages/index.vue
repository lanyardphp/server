<script setup lang="ts">
import type { WelcomePage } from '~/types/api';

useHead({ title: 'Welcome' });

const session = await useSession();
const { data: page } = await usePageData<WelcomePage>();

const docs = 'https://github.com/lanyardphp/lanyard/tree/main/docs';

const tryThis = [
    {
        icon: 'i-lucide-fingerprint',
        title: 'Passkeys',
        text: 'Add one, sign out, and sign in from the email field’s autofill or with “Sign in with a passkey”.',
    },
    {
        icon: 'i-lucide-smartphone',
        title: 'Second factors',
        text: 'An authenticator app, a security key or a passkey, with recovery codes as a way back in. An emailed code is on offer too, as an extra step that isn’t a second factor.',
    },
    {
        icon: 'i-lucide-chevrons-up',
        title: 'Step-up',
        text: 'Security settings ask you to verify again after 15 minutes, with the strongest proof the account has.',
    },
    {
        icon: 'i-lucide-monitor-smartphone',
        title: 'Devices and sessions',
        text: 'See every browser and session signed in, end one, or sign out everywhere else.',
    },
    {
        icon: 'i-lucide-map-pin',
        title: 'Risk signals',
        text: 'A new device, a run of failed attempts, a new country or impossible travel. Start the app with KEYRING_LOCATOR=demo to pick a city on the login page.',
    },
    {
        icon: 'i-lucide-history',
        title: 'The security log and emails',
        text: 'Every sign in and change is listed under Settings → Security. Emails go to storage/logs/laravel.log, and /emails shows each one while running locally.',
    },
];

/**
 * A secret in groups of four, the way authenticator apps show one, with
 * four groups to a line.
 */
function inFours(secret: string): string {
    return (secret.match(/.{1,16}/g) ?? [secret])
        .map((line) => line.match(/.{1,4}/g)?.join(' ') ?? line)
        .join('\n');
}
</script>

<template>
    <div v-if="page" class="min-h-svh bg-ground text-ink">
        <header
            class="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6"
        >
            <ULink
                raw
                to="/"
                class="flex items-center gap-2.5 rounded-lg text-[15px] font-medium"
            >
                <LanyardMark class="size-8 text-ink" />
                {{ session.name }}
            </ULink>

            <nav class="flex items-center gap-2">
                <UButton
                    v-if="session.user"
                    to="/dashboard"
                    color="neutral"
                    variant="outline"
                    size="sm"
                >
                    Dashboard
                </UButton>
                <template v-else>
                    <UButton to="/login" variant="ghost" size="sm"
                        >Log in</UButton
                    >
                    <UButton
                        to="/register"
                        color="neutral"
                        variant="outline"
                        size="sm"
                    >
                        Register
                    </UButton>
                </template>
            </nav>
        </header>

        <main
            class="mx-auto w-full max-w-5xl space-y-12 px-4 pt-4 pb-16 sm:px-6 lg:pt-8"
        >
            <section
                class="overflow-hidden rounded-2xl border border-line bg-paper"
            >
                <div class="max-w-2xl space-y-5 px-6 py-10 sm:px-10 sm:py-14">
                    <!-- Without the demo accounts this isn't the demo, but
                    the organisation's own start page. -->
                    <h1
                        class="text-3xl font-medium tracking-[-0.02em] sm:text-[2.75rem] sm:leading-[1.1]"
                    >
                        {{
                            page.demoAccounts
                                ? 'Lanyard, running locally'
                                : session.name
                        }}
                    </h1>
                    <p
                        v-if="page.demoAccounts"
                        class="text-base text-muted-ink sm:text-lg"
                    >
                        One account for all of an organisation’s apps. Sign in
                        with one of the demo accounts below, or register your
                        own, and try passkeys, second factors, step-up, devices
                        and sessions, risk signals and the security log.
                    </p>
                    <p v-else class="text-base text-muted-ink sm:text-lg">
                        This is where you sign in to your organisation’s apps.
                    </p>
                    <div class="flex flex-wrap gap-3 pt-1">
                        <UButton v-if="session.user" to="/dashboard">
                            Go to the dashboard
                        </UButton>
                        <UButton v-else to="/login">Log in</UButton>
                        <UButton
                            v-if="page.demoAccounts"
                            :to="docs"
                            target="_blank"
                            rel="noreferrer"
                            color="neutral"
                            variant="outline"
                            trailing-icon="i-lucide-arrow-up-right"
                        >
                            Lanyard docs
                        </UButton>
                    </div>
                </div>
            </section>

            <section
                v-if="page.demoAccounts"
                aria-labelledby="accounts"
                class="space-y-4"
            >
                <div class="space-y-1">
                    <h2
                        id="accounts"
                        class="text-xl font-medium tracking-tight"
                    >
                        Demo accounts
                    </h2>
                    <p class="text-sm text-muted-ink">
                        Both use the password
                        <code
                            class="rounded bg-ground-2 px-1 font-mono text-ink"
                            >{{ page.demoAccounts.password }}</code
                        >. To put them back the way they started, run
                        <code
                            class="rounded bg-ground-2 px-1 font-mono text-ink"
                            >php artisan example:reset</code
                        >.
                    </p>
                </div>

                <div class="grid gap-4 md:grid-cols-2 md:items-start">
                    <InsetCard>
                        <div class="px-3 pt-2.5 pb-2">
                            <h3 class="text-sm font-medium">Password only</h3>
                            <p
                                class="mt-0.5 text-[13px] leading-5 text-muted-ink"
                            >
                                Everyone needs a second factor here, so signing
                                in takes you to Settings → Security to add one
                                before anything else opens up.
                            </p>
                        </div>
                        <InsetCardBody>
                            <dl class="divide-y divide-hairline">
                                <DemoCredential
                                    label="Email"
                                    value="demo@keyring.test"
                                />
                                <DemoCredential
                                    label="Password"
                                    :value="page.demoAccounts.password"
                                />
                            </dl>
                        </InsetCardBody>
                    </InsetCard>

                    <InsetCard>
                        <div class="flex items-start gap-4 px-3 pt-2.5 pb-2">
                            <div class="flex-1">
                                <h3 class="text-sm font-medium">
                                    With an authenticator app
                                </h3>
                                <p
                                    class="mt-0.5 text-[13px] leading-5 text-muted-ink"
                                >
                                    Scan the code with any authenticator app, or
                                    type the secret in. A code only works during
                                    its own 30 seconds.
                                </p>
                            </div>
                            <!-- Made on the server from the seeded secret. -->
                            <div
                                class="size-20 shrink-0 rounded-md border border-hairline bg-white p-1.5 [&_svg]:size-full"
                                role="img"
                                aria-label="QR code for the authenticator app secret"
                                v-html="page.demoAccounts.totpQr"
                            />
                        </div>
                        <InsetCardBody>
                            <dl class="divide-y divide-hairline">
                                <DemoCredential
                                    label="Email"
                                    value="2fa@keyring.test"
                                />
                                <!-- In fours, as authenticator apps show it,
                                and four to a line, so no group is left on its
                                own. Copying takes it whole. -->
                                <DemoCredential
                                    label="Secret"
                                    :value="page.demoAccounts.totpSecret"
                                    :shown="
                                        inFours(page.demoAccounts.totpSecret)
                                    "
                                />
                                <DemoCredential
                                    label="Recovery code"
                                    :value="page.demoAccounts.recoveryCode"
                                />
                            </dl>
                        </InsetCardBody>
                    </InsetCard>
                </div>
            </section>

            <section
                v-if="page.demoAccounts"
                aria-labelledby="try"
                class="space-y-5"
            >
                <h2 id="try" class="text-xl font-medium tracking-tight">
                    Things to try
                </h2>

                <ul class="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                    <li
                        v-for="item in tryThis"
                        :key="item.title"
                        class="flex gap-3"
                    >
                        <RowIcon :name="item.icon" />
                        <div class="space-y-1 pt-1">
                            <h3 class="text-sm font-medium">
                                {{ item.title }}
                            </h3>
                            <p class="text-[13px] leading-5 text-muted-ink">
                                {{ item.text }}
                            </p>
                        </div>
                    </li>
                </ul>
            </section>
        </main>
    </div>
</template>
