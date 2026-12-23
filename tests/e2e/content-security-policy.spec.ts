import { createHash, randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { baseURL } from './env';
import {
    artisan,
    configureApp,
    createUser,
    currentTotp,
    forgetRateLimits,
    signInWithPassword,
} from './helpers';

/** Styles by their hash alone, at least one: never 'unsafe-inline'. */
const HASHED_STYLES = /style-src 'self'( 'sha256-[\w+/]+=*')+;/;

/**
 * The app's documents carry its policy enforced, as every host serves it
 * (web/.output/csp.caddy, which docker/caddy/spa imports), so a script or
 * style the policy refuses breaks the page in every spec instead of being
 * reported.
 */
test('the app enforces its content security policy', async ({ page }) => {
    const response = await page.goto('/login');
    // Beside the frame-ancestors one every page sends.
    expect(await response!.headerValue('content-security-policy')).toContain(
        "script-src 'self'",
    );
    expect(await response!.headerValue('content-security-policy')).toMatch(
        HASHED_STYLES,
    );
    expect(
        await response!.headerValue('content-security-policy-report-only'),
    ).toBeNull();
});

/**
 * Lanyard's consent, no-access, logout and error pages are the Nuxt app's
 * documents: the app's own policy in a header, with the build's script
 * hashes, and nothing it refuses, where they used to carry a policy of
 * their own in a meta tag.
 */
test('Lanyard’s pages get the app’s policy', async ({ page }) => {
    const refused: string[] = [];
    page.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) {
            refused.push(message.text());
        }
    });

    const response = await page.goto('/interaction/logout');
    const policy = await response!.headerValue('content-security-policy');

    expect(policy).toMatch(/script-src 'self' 'sha256-/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toMatch(HASHED_STYLES);
    expect(policy).toBe(
        (await page.request.get('/login')).headers()['content-security-policy'],
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'That didn’t work',
    );
    await expect(
        page.locator('meta[http-equiv="Content-Security-Policy"]'),
    ).toHaveCount(0);
    expect(refused).toEqual([]);
});

/**
 * Nuxt UI adds a <style> with its colours as the app starts, which no
 * built page holds, so the build works its text out and hashes it
 * (web/scripts/nuxt-ui-colors.ts). A colour or Nuxt UI change the build
 * missed fails here.
 */
test('every style the app adds while it runs has its hash in the policy', async ({
    page,
}) => {
    const response = await page.goto('/login');
    const policy = await response!.headerValue('content-security-policy');
    await expect(page.locator('style#nuxt-ui-colors')).toHaveCount(1);

    const styles = await page
        .locator('style')
        .evaluateAll((elements) =>
            elements.map((element) => element.textContent ?? ''),
        );

    for (const style of styles) {
        const hash = createHash('sha256').update(style).digest('base64');
        expect(policy, style.slice(0, 80)).toContain(`'sha256-${hash}'`);
    }
});

type Visitor =
    | 'guest'
    | 'newcomer'
    | 'signing in'
    | 'person'
    | 'eligible owner'
    | 'owner';

const APP = { id: randomUUID(), name: 'Policy check' };

/**
 * Every page of the app by its file under web/app/pages, with an address
 * that opens it and whom it's for; the test below fails when a page is
 * missing. The pages an emailed link opens get a made-up token, and
 * Lanyard's pages no handle: each then says the link or the page has
 * expired. Their own specs take them through their working states.
 */
const PAGES: Record<string, [path: string, visitor: Visitor]> = {
    '[...path].vue': ['/no-such-page', 'guest'],
    'index.vue': ['/', 'guest'],
    'login/index.vue': ['/login', 'guest'],
    'register.vue': ['/register', 'guest'],
    'forgot-password.vue': ['/forgot-password', 'guest'],
    'reset-password/[token].vue': [
        '/reset-password/a-token?email=someone%40keyring.test',
        'guest',
    ],
    'email/verify/[id]/[hash].vue': [
        '/email/verify/1/a-hash?expires=1&signature=a-signature',
        'guest',
    ],
    'email-changes/[change]/[action]/[token].vue': [
        '/email-changes/1/confirm/a-token',
        'guest',
    ],
    'devices/[device]/report.vue': ['/devices/a-device/report', 'guest'],
    'email/verify/index.vue': ['/email/verify', 'newcomer'],
    'login/challenge/[[factor]].vue': ['/login/challenge', 'signing in'],
    'dashboard.vue': ['/dashboard', 'person'],
    'agents.vue': ['/agents', 'person'],
    'settings/index.vue': ['/settings', 'person'],
    'settings/profile.vue': ['/settings/profile', 'person'],
    'settings/security.vue': ['/settings/security', 'person'],
    'settings/appearance.vue': ['/settings/appearance', 'person'],
    'confirm/[[factor]].vue': ['/confirm', 'person'],
    'interaction/consent.vue': ['/interaction/consent', 'person'],
    'interaction/no-access.vue': ['/interaction/no-access', 'person'],
    'interaction/logout.vue': ['/interaction/logout', 'person'],
    'interaction/error.vue': ['/interaction/error', 'person'],
    'admin/activate.vue': ['/admin/activate', 'eligible owner'],
    'admin/index.vue': ['/admin', 'owner'],
    'admin/apps/index.vue': ['/admin/apps', 'owner'],
    'admin/apps/new.vue': ['/admin/apps/new', 'owner'],
    'admin/apps/[client].vue': [`/admin/apps/${APP.id}`, 'owner'],
    'admin/agents.vue': ['/admin/agents', 'owner'],
    'admin/requests.vue': ['/admin/requests', 'owner'],
    'admin/reviews/index.vue': ['/admin/reviews', 'owner'],
    'admin/reviews/[review].vue': ['/admin/reviews/1', 'owner'],
    'admin/activity.vue': ['/admin/activity', 'owner'],
    'admin/reports.vue': ['/admin/reports', 'owner'],
    'admin/keys.vue': ['/admin/keys', 'owner'],
    'admin/roles.vue': ['/admin/roles', 'owner'],
    'admin/people/index.vue': ['/admin/people', 'owner'],
    'admin/people/[person].vue': ['/admin/people/1', 'owner'],
    'admin/groups/index.vue': ['/admin/groups', 'owner'],
    'admin/groups/[group].vue': ['/admin/groups/1', 'owner'],
    'admin/minimum-levels.vue': ['/admin/minimum-levels', 'owner'],
    'admin/lockouts.vue': ['/admin/lockouts', 'owner'],
};

function pageFiles(): string[] {
    return readdirSync('web/app/pages', { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.vue'))
        .sort();
}

/**
 * A page in a context that gathers, from all its pages, what their policy
 * refuses (the browser's console line, and a securitypolicyviolation event
 * for each) and every request to an origin other than the app's.
 */
async function watchedPage(
    browser: Browser,
    found: { refused: string[]; elsewhere: string[] },
): Promise<Page> {
    const context = await browser.newContext({
        colorScheme: 'light',
    });

    await context.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', (event) =>
            console.error(
                `Content Security Policy: ${event.effectiveDirective} refused ${event.blockedURI}`,
            ),
        ),
    );
    context.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) {
            found.refused.push(`${message.page()?.url()}: ${message.text()}`);
        }
    });
    context.on('request', (request) => {
        // A data: URL, which img-src allows, has no origin and goes nowhere.
        const { origin } = new URL(request.url());

        if (origin !== baseURL && origin !== 'null') {
            found.elsewhere.push(`${request.frame().url()}: ${request.url()}`);
        }
    });

    return context.newPage();
}

/** The page in the system's dark theme, then its light one, which it follows. */
async function inBothThemes(page: Page): Promise<void> {
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
}

async function openPagesFor(page: Page, visitor: Visitor): Promise<void> {
    const paths = Object.values(PAGES)
        .filter(([, whom]) => whom === visitor)
        .map(([path]) => path);

    for (const path of paths) {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        await inBothThemes(page);
    }
}

/**
 * The policy holds on every page: in both themes, as whoever the page is
 * for, through a theme switch, the console's sheet on a phone and a toast,
 * the browser refuses nothing and nothing loads from another origin.
 */
test('no page of the app is refused anything or reaches another origin', async ({
    browser,
}) => {
    test.setTimeout(240_000);
    expect(Object.keys(PAGES).sort()).toEqual(pageFiles());
    const found = { refused: [] as string[], elsewhere: [] as string[] };
    forgetRateLimits();

    await openPagesFor(await watchedPage(browser, found), 'guest');

    // Someone who registers is signed in at once with this setting, before
    // they verify their address.
    const newcomer = await watchedPage(browser, found);
    await configureApp({ KEYRING_REVEAL_TAKEN: 'true' });
    try {
        await newcomer.goto('/register');
        await newcomer.getByLabel('Name').fill('New Person');
        await newcomer
            .getByLabel('Work email')
            .fill(`e2e-${randomUUID()}@keyring.test`);
        await newcomer
            .getByLabel('Password', { exact: true })
            .fill('a passphrase long enough alone');
        await newcomer
            .getByLabel('Confirm password')
            .fill('a passphrase long enough alone');
        await newcomer.getByRole('button', { name: 'Create account' }).click();
        await expect(newcomer).toHaveURL(/\/email\/verify$/);
        await openPagesFor(newcomer, 'newcomer');
    } finally {
        await configureApp();
    }

    const user = createUser({ twoFactor: true });
    const person = await watchedPage(browser, found);
    await signInWithPassword(person, user.email, user.password);
    await expect(
        person.getByLabel('Code from your authenticator app'),
    ).toBeVisible();
    await openPagesFor(person, 'signing in');
    await person
        .getByLabel('Code from your authenticator app')
        .fill(await currentTotp(user.totpSecret));
    await person.getByRole('button', { name: 'Verify' }).click();
    await expect(person).toHaveURL(/\/dashboard$/);
    await openPagesFor(person, 'person');

    await person.goto('/dashboard');
    const theme = person.getByRole('group', { name: 'Theme' });
    await theme.getByRole('button', { name: 'Dark' }).click();
    await expect(person.locator('html')).toHaveClass(/\bdark\b/);
    await theme.getByRole('button', { name: 'Follow system' }).click();
    await expect(person.locator('html')).not.toHaveClass(/\bdark\b/);

    artisan('lanyard:admin', 'grant', user.email, 'owner', '--no-interaction');
    await openPagesFor(person, 'eligible owner');
    artisan(
        'lanyard:break-glass',
        user.email,
        '--reason=Checking every page against its policy',
        '--no-interaction',
    );
    artisan(
        'lanyard:client',
        APP.name,
        `--id=${APP.id}`,
        '--redirect-uri=https://policy-check.example.test/callback',
        '--no-interaction',
    );
    await openPagesFor(person, 'owner');

    await person.goto(`/admin/apps/${APP.id}`);
    await person
        .getByRole('navigation', { name: `${APP.name} sections` })
        .getByRole('link', { name: 'Access' })
        .click();
    await person.getByRole('radio', { name: /^Everyone/ }).check();
    await person.getByRole('button', { name: 'Save' }).click();
    await expect(
        person
            .getByRole('region', { name: /^Notifications/ })
            .getByText('Saved.'),
    ).toBeVisible();
    await inBothThemes(person);

    await person.setViewportSize({ width: 375, height: 740 });
    await person.goto('/admin');
    await person.getByRole('button', { name: 'Toggle sidebar' }).click();
    await expect(person.getByRole('dialog')).toBeVisible();
    await inBothThemes(person);

    expect(found.refused).toEqual([]);
    expect(found.elsewhere).toEqual([]);
});
