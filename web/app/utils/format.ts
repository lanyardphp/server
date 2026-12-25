/**
 * What Keyring stores, shown the same way on every page: places, factors,
 * times and a session's level.
 */

/** A location as Keyring keeps it (keyring.devices.locator). */
export type Place = {
    country?: string;
    region?: string;
    city?: string;
} | null;

/** A session's level, as Keyring names it (SessionAssurance::level()). */
export type Assurance = 'None' | 'AAL1' | 'AAL2' | 'AAL3';

const countries = new Intl.DisplayNames(undefined, { type: 'region' });

/**
 * "Tokyo, Japan", or whatever part of it is known. Locators give the
 * country as a two letter code.
 */
export function place(location: Place | undefined): string | null {
    if (!location) {
        return null;
    }

    let country = location.country;

    try {
        country = country ? countries.of(country) : undefined;
    } catch {
        // Not a code the browser knows: show it as it came.
    }

    return [location.city, country].filter(Boolean).join(', ') || null;
}

/** How each factor's key reads in a sentence. */
const factorNames: Record<string, string> = {
    password: 'password',
    passkey: 'passkey',
    'security-key': 'security key',
    totp: 'authenticator app',
    'email-code': 'emailed code',
    recovery: 'recovery code',
};

export function factorName(factor: string): string {
    return factorNames[factor] ?? factor;
}

/** "Authenticator app": a factor's name heading a line. */
export function factorTitle(factor: string): string {
    const name = factorName(factor);

    return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "password and authenticator app" */
export function factorList(factors: string[]): string {
    const names = factors.map(factorName);

    return names.length > 1
        ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
        : (names[0] ?? '');
}

/** "3 codes", "1 code" */
export function plural(count: number, one: string, many: string): string {
    return `${count} ${count === 1 ? one : many}`;
}

const timeAgo = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

/** "5 minutes ago", "in 2 hours", "yesterday", or "never" for no time at all. */
export function ago(iso: string | null): string {
    if (!iso) {
        return 'never';
    }

    const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60000);

    if (Math.abs(minutes) < 60) {
        return timeAgo.format(minutes, 'minute');
    }

    if (Math.abs(minutes) < 60 * 24) {
        return timeAgo.format(Math.round(minutes / 60), 'hour');
    }

    return timeAgo.format(Math.round(minutes / 60 / 24), 'day');
}

const fullDateTime = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
});

/** The full date and time on a 24-hour clock, as the app's other times: a title beside a relative one, or a report's cell. */
export function fullDate(iso: string): string {
    return fullDateTime.format(new Date(iso));
}

const clock = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

/** Whether a moment fell on today's date, in the viewer's time zone. */
export function isToday(iso: string): boolean {
    return new Date(iso).toDateString() === new Date().toDateString();
}

/** "09:41" for a time today, the full date and time for any other day. */
export function timeOrDate(iso: string): string {
    return isToday(iso) ? clock.format(new Date(iso)) : fullDate(iso);
}

// What the session has proved, as Keyring counts it. A password and an
// emailed code is still one factor, and AAL3 takes a security key whose
// maker vouched for it when it was added (SECURITY_KEY_ATTESTATION).
export const assuranceLabels: Record<Assurance, string> = {
    None: 'Nothing proved lately',
    AAL1: 'One factor (AAL1)',
    AAL2: 'Two factors (AAL2)',
    AAL3: 'Attested security key (AAL3)',
};

/**
 * Two factors or more is where this app wants everyone, so those get an
 * "on" tag; less is a plain tag. The words say which, never a colour.
 */
export function assuranceTag(assurance: Assurance) {
    return assurance === 'AAL2' || assurance === 'AAL3'
        ? {}
        : ({ color: 'neutral', variant: 'outline' } as const);
}
