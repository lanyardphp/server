<script setup lang="ts">
import type { DashboardPage } from '~/types/api';

/**
 * The demo's "things to try" cards. A few depend on how the app was
 * started, so those say whether their setting is on.
 */
const { settings } = defineProps<{ settings: DashboardPage['demoSettings'] }>();

type Step = {
    title: string;
    text: string;
    /** Where to go to try it, if there's anywhere. */
    to?: string;
    where: string;
    /** For the ones that need a setting: whether it's on. */
    setting?: { on: boolean; name: string };
    /** A page Laravel serves, opened in a tab of its own. */
    external?: boolean;
};

const steps = computed<Step[]>(() => [
    {
        title: 'Add a passkey',
        text: 'Add one, then sign out and use “Sign in with a passkey”, or pick it from the email field’s autofill.',
        to: '/settings/security',
        where: 'Settings → Security → Add',
    },
    {
        title: 'Add a second factor',
        text: 'Everyone needs one here, so a new account is sent to Security until it has a passkey, a security key or an authenticator app. The first one comes with recovery codes.',
        to: '/settings/security',
        where: 'Settings → Security',
    },
    {
        title: 'Try step-up',
        text: 'Security settings need a verification from the last 15 minutes, with the strongest proof your account has: if you have a security key, that’s what it asks for.',
        to: '/settings/security',
        where: 'Settings → Security',
    },
    {
        title: 'End your other sessions',
        text: 'Sign in from a second browser, then see both here. End one, sign out everywhere else, or tick the box to do it while adding or removing a sign-in method.',
        to: '/settings/security',
        where: 'Settings → Security',
    },
    {
        title: 'Trip a risk signal',
        text: 'Get the password wrong five times, wait a minute, then sign in: Keyring emails you about the failed attempts. Get the password right and the code wrong, and the next sign in asks “Was this you?”. Recent activity shows what was found and what was done.',
        to: '/settings/security',
        where: 'Settings → Security → Recent activity',
    },
    {
        title: 'Travel faster than a plane',
        text:
            settings.locator === 'demo'
                ? 'Sign out and pick a city on the login page. Paris after London is a new country, and asks for a second factor. Tokyo a minute later is impossible travel too, and the sign in is refused.'
                : 'Start the app with KEYRING_LOCATOR=demo and the login page lets you pretend to be in London, Paris, New York or Tokyo, to trip the new country and impossible travel signals.',
        to: '/settings/security',
        where: 'Settings → Security → devices',
        setting: {
            on: settings.locator === 'demo',
            name: 'KEYRING_LOCATOR=demo',
        },
    },
    {
        title: 'Use a breached password',
        text: breachText(),
        to: '/settings/security',
        where: 'Settings → Security → Change password',
        setting: {
            on: settings.breachCheck.signIns,
            name: 'BREACHED_PASSWORD_CHECK=true',
        },
    },
    {
        title: 'Change your email',
        text: 'The new address must confirm, and the old one gets an undo link. For a week afterwards, a sign in counts the change as a risk signal.',
        to: '/settings/profile',
        where: 'Settings → Profile',
    },
    {
        title: 'Read the emails',
        text: settings.emailPreviews
            ? 'Every email Keyring sends, with sample content. The ones sent for real go to storage/logs/laravel.log.'
            : 'Emails go to storage/logs/laravel.log. While running locally, /emails shows every one Keyring sends, with sample content.',
        // The gallery only exists locally: anywhere else it's a 404.
        to: settings.emailPreviews ? '/emails' : undefined,
        where: '/emails',
        setting: { on: settings.emailPreviews, name: 'APP_ENV=local' },
        external: true,
    },
]);

function breachText(): string {
    const { signIns, newPasswords } = settings.breachCheck;
    const start = signIns
        ? 'Signing in'
        : 'With BREACHED_PASSWORD_CHECK=true, signing in';
    const text = `${start} with a password from a known breach holds you on Security until you choose another (the demo accounts’ “password” is one), and a breached new password is refused.`;

    if (signIns) {
        return text;
    }

    return newPasswords
        ? `${text} For now only new passwords are checked, as Keyring does in production.`
        : `${text} Every check asks Have I Been Pwned, so Keyring only checks new passwords in production unless you say otherwise.`;
}

function linkOf(step: Step) {
    if (step.to === undefined) {
        return { is: 'div', attrs: { class: 'rounded-xl' } };
    }

    const attrs = { class: 'group block rounded-xl' };

    return step.external
        ? {
              is: 'a',
              attrs: {
                  ...attrs,
                  href: step.to,
                  target: '_blank',
                  rel: 'noreferrer',
              },
          }
        : {
              is: resolveComponent('ULink'),
              attrs: { ...attrs, to: step.to, raw: true },
          };
}
</script>

<template>
    <section aria-labelledby="things-to-try" class="flex flex-col gap-3.5">
        <div class="space-y-1">
            <h2 id="things-to-try" class="text-[22px] font-medium">
                Things to try
            </h2>
            <p class="text-sm text-muted-ink">
                Everything here is Keyring, swapped in for Fortify. The
                <a
                    href="https://github.com/entity/keyring/tree/main/docs"
                    target="_blank"
                    rel="noreferrer"
                    class="text-link underline underline-offset-4 hover:text-ink"
                    >docs</a
                >
                explain each one.
            </p>
        </div>

        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <component
                :is="linkOf(step).is"
                v-for="step in steps"
                :key="step.title"
                v-bind="linkOf(step).attrs"
            >
                <InsetCard
                    class="h-full transition-[box-shadow,transform] duration-150 ease-out-quint group-active:scale-[0.99]"
                >
                    <div
                        class="flex min-h-9 items-center justify-between gap-2 px-3 pt-1.5 pb-0.5"
                    >
                        <h3 class="text-sm font-medium">{{ step.title }}</h3>
                        <UBadge
                            v-if="step.setting"
                            v-bind="
                                step.setting.on
                                    ? {}
                                    : { color: 'neutral', variant: 'outline' }
                            "
                            :title="step.setting.name"
                        >
                            {{ step.setting.on ? 'On' : 'Off' }}
                        </UBadge>
                    </div>
                    <InsetCardBody
                        class="flex flex-1 flex-col gap-4 p-4 transition-colors duration-150 group-hover:bg-paper/60 group-focus-visible:bg-paper/60"
                    >
                        <p class="text-[13px] leading-5 text-muted-ink">
                            {{ step.text }}
                        </p>
                        <p
                            class="mt-auto flex flex-wrap items-center gap-x-1 text-xs text-muted-ink"
                        >
                            <template v-if="step.setting && !step.setting.on">
                                Needs
                                <code
                                    class="rounded bg-ground-2 px-1 font-mono text-ink"
                                    >{{ step.setting.name }}</code
                                >
                            </template>
                            <template v-else>
                                {{ step.where }}
                                <UIcon
                                    v-if="step.to"
                                    name="i-lucide-arrow-right"
                                    class="size-3 transition-transform duration-150 group-hover:translate-x-0.5"
                                    aria-hidden="true"
                                />
                            </template>
                        </p>
                    </InsetCardBody>
                </InsetCard>
            </component>
        </div>
    </section>
</template>
