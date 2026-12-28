import { expect, type Page, test } from '@playwright/test';
import {
    createUser,
    expectSignInParts,
    signInWithPassword,
    signInWithTwoFactors,
} from './helpers';

/** The ridge field: the logo's arches drawn behind the sign-in card. */
const ridgeField = (page: Page) => page.locator('[data-slot="ridge-field"]');

test('only the sign-in page stands on the ridge field', async ({ page }) => {
    await page.goto('/login');

    await expect(ridgeField(page)).toHaveAttribute('aria-hidden', 'true');
    await expect(ridgeField(page).locator('path')).toHaveCount(10);
    await expect(ridgeField(page)).toHaveCSS('pointer-events', 'none');
    await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible();
    await expect(page.getByText('Runs on Lanyard')).toBeVisible();

    await page.goto('/forgot-password');
    await expect(
        page.getByRole('heading', { name: 'Forgot password' }),
    ).toBeVisible();
    await expect(ridgeField(page)).toHaveCount(0);
});

test('the other sign-in pages are made of the sign-in page’s parts', async ({
    page,
}) => {
    await page.goto('/login');
    await page.getByLabel('Work email').fill('someone@keyring.test');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expectSignInParts(page);

    await page.goto('/register');
    await expectSignInParts(page);
    await expect(page.getByLabel('Work email')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

    await page.goto('/forgot-password');
    await expectSignInParts(page);
    await expect(page.getByLabel('Work email')).toBeVisible();
    await expect(page.getByRole('link', { name: 'sign in' })).toBeVisible();

    await page.goto('/reset-password/token?email=someone%40keyring.test');
    await expectSignInParts(page);
    await expect(page.getByLabel('Work email')).toHaveValue(
        'someone@keyring.test',
    );
});

test('on a phone the not-found page is a sign-in card whose way back looks like a link', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto('/no-such-page');

    const heading = page.getByRole('heading', { name: 'Page not found' });
    await expect(heading).toHaveCSS('font-size', '23px');
    await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible();
    await expect(page.getByText('Runs on Lanyard')).toBeVisible();

    const back = page.getByRole('link', { name: 'Go to the start page' });
    await expect(back).toHaveCSS('text-decoration-line', 'underline');
    const colour = (element: Element) => getComputedStyle(element).color;
    expect(await back.evaluate(colour)).not.toBe(
        await page.getByText('Nothing is at this address.').evaluate(colour),
    );
    const box = await back.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.x).toBeGreaterThanOrEqual(16);
});

test('the person header says which page is open', async ({ page }) => {
    const user = createUser({ twoFactor: true });
    await signInWithTwoFactors(page, user);

    const nav = page.getByRole('navigation', { name: 'Account' });
    const apps = nav.getByRole('link', { name: 'Your apps' });
    const security = nav.getByRole('link', { name: 'Security' });
    const agents = nav.getByRole('link', { name: 'Agents' });

    await expect(apps).toHaveAttribute('aria-current', 'page');
    await expect(security).not.toHaveAttribute('aria-current');
    await expect(agents).not.toHaveAttribute('aria-current');

    await agents.click();
    await expect(page).toHaveURL(/\/agents$/);
    await expect(agents).toHaveAttribute('aria-current', 'page');
    await expect(apps).not.toHaveAttribute('aria-current');

    await security.click();
    await expect(page).toHaveURL(/\/settings\/security/);
    await expect(security).toHaveAttribute('aria-current', 'page');
    await expect(agents).not.toHaveAttribute('aria-current');

    // The current page is underlined in Signal Blue, the others aren't.
    await expect(security).toHaveCSS(
        'border-bottom-color',
        'rgb(43, 123, 255)',
    );
    await expect(apps).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)');
});

test('hovering Security in the person header fetches nothing ahead, it may ask for a fresh sign-in', async ({
    page,
}) => {
    const user = createUser({ twoFactor: true });
    await signInWithTwoFactors(page, user);
    await page.clock.install();

    // A pointer resting on a link asks for its page's data under /api.
    const prefetched: string[] = [];
    page.on('request', (request) => {
        const path = new URL(request.url()).pathname;

        if (path.startsWith('/api/')) {
            prefetched.push(path);
        }
    });
    const nav = page.getByRole('navigation', { name: 'Account' });

    await nav.getByRole('link', { name: 'Security' }).hover();
    await page.clock.runFor(1000);

    // The other links still prefetch; Agents' request comes after any
    // Security one would have.
    const agentsPrefetch = page.waitForRequest(
        (request) => new URL(request.url()).pathname === '/api/agents',
    );
    await nav.getByRole('link', { name: 'Agents' }).hover();
    await page.clock.runFor(1000);
    await agentsPrefetch;

    expect(prefetched).toEqual(['/api/agents']);
});

test('on a phone the person header keeps every link in reach without scrolling sideways', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 740 });
    const user = createUser({ twoFactor: true });
    await signInWithTwoFactors(page, user);

    const nav = page.getByRole('navigation', { name: 'Account' });
    for (const name of ['Your apps', 'Security', 'Agents']) {
        await expect(nav.getByRole('link', { name })).toBeInViewport();
    }
    await expect(page.getByRole('group', { name: 'Theme' })).toBeInViewport();

    const overflow = await page.evaluate(
        () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);

    await page.getByRole('button', { name: user.name }).click();
    await expect(
        page.getByRole('menuitem', { name: 'Settings' }),
    ).toBeVisible();
});

test('the launcher says when and how this session signed in, and its level in a neutral tag', async ({
    page,
}) => {
    const user = createUser({ twoFactor: true });
    await signInWithTwoFactors(page, user);

    const session = page.getByRole('region', { name: 'Your session' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(session.getByRole('heading', { level: 1 })).toHaveText(
        /^Good (morning|afternoon|evening), E2E$/,
    );
    await expect(session.getByRole('img', { name: 'Signed in' })).toBeVisible();
    await expect(session).toContainText(
        /Signed in at \d\d:\d\d with your password and authenticator app/,
    );

    // Two factors is an "on" tag: link-blue words on the wash, no border.
    const tag = session.getByText('Two factors (AAL2)', { exact: true });
    await expect(tag).toHaveCSS('color', 'rgb(30, 102, 216)');
    await expect(tag).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
});

test('the security page’s fields and buttons are 44 px targets', async ({
    page,
}) => {
    const user = createUser({ twoFactor: true });
    await signInWithTwoFactors(page, user);

    await page.goto('/settings/security');
    await expectSignInParts(page);

    await page.getByRole('button', { name: 'Change' }).click();
    await expect(page.getByLabel('Current password')).toBeVisible();
    await expectSignInParts(page);
});

test('in dark mode the code boxes on the two-factor challenge keep their outline', async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    const user = createUser({ twoFactor: true });
    await signInWithPassword(page, user.email, user.password);

    // The field and the card are the same paper in dark mode, so the
    // field line is what shows where each box is.
    const box = page.locator('[data-slot="code-box"]').first();
    await expect(box).toHaveCSS('border-top-width', '1px');
    await expect(box).toHaveCSS('border-top-color', 'rgb(98, 104, 117)');
});

test('a person’s page whose data fails says so under its header, never left blank', async ({
    page,
}) => {
    const user = createUser({ twoFactor: true });
    await signInWithTwoFactors(page, user);
    await page.route('**/api/dashboard', (route) =>
        route.fulfill({
            status: 503,
            json: { message: 'Service Unavailable' },
        }),
    );

    await page.reload();

    await expect(
        page.getByRole('heading', { level: 1, name: 'Something went wrong' }),
    ).toBeVisible();
    await expect(page.getByText('Try again in a moment.')).toBeVisible();
    await expect(
        page.getByRole('navigation', { name: 'Account' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard$/);
});

test('a page whose data takes more than a moment shows a bar along the top until it comes', async ({
    page,
}) => {
    const user = createUser({ twoFactor: true });
    await signInWithTwoFactors(page, user);
    // The page loads again under the fake clock, so its own load's timers
    // are the clock's too.
    await page.clock.install();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const bar = page.locator('.nuxt-loading-indicator');
    await expect(bar).toHaveAttribute('style', /opacity: 0;/);
    const { promise: answered, resolve: answer } =
        Promise.withResolvers<void>();
    await page.route('**/api/agents', async (route) => {
        await answered;
        await route.continue();
    });
    const asked = page.waitForRequest('**/api/agents');

    await page
        .getByRole('navigation', { name: 'Account' })
        .getByRole('link', { name: 'Agents' })
        .click();
    await asked;
    await page.clock.runFor(250);
    await expect(bar).toHaveAttribute('style', /opacity: 1;/);
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(
        'Your agents',
    );

    answer();
    await expect(
        page.getByRole('heading', { level: 1, name: 'Your agents' }),
    ).toBeVisible();
    await page.clock.runFor(500);
    await expect(bar).toHaveAttribute('style', /opacity: 0;/);
});

test('until the first page renders, Lanyard’s mark says the app is loading, in the theme’s colours', async ({
    page,
}) => {
    // The head's script sets the theme as the page loads, so each theme is a
    // load of its own.
    for (const [theme, soft] of [
        ['dark', 'rgb(195, 200, 209)'],
        ['light', 'rgb(58, 63, 75)'],
    ] as const) {
        await page.emulateMedia({
            colorScheme: theme,
            reducedMotion: 'reduce',
        });
        const { promise: answered, resolve: answer } =
            Promise.withResolvers<void>();
        await page.route('**/api/session', async (route) => {
            await answered;
            await route.continue();
        });

        await page.goto('/login');

        // --soft, the moment before it shows, which reduced motion keeps,
        // and the lit ridge's pulse stilled.
        const mark = page.getByRole('status', { name: 'Loading' });
        await expect(mark, theme).toBeVisible();
        await expect(mark, theme).toHaveCSS('color', soft);
        await expect(mark, theme).toHaveCSS('animation-delay', '0.3s');
        await expect(mark.locator('.stroke-signal'), theme).toHaveCSS(
            'animation-iteration-count',
            '1',
        );

        answer();
        await expect(page.getByLabel('Work email')).toBeVisible();
        await expect(mark).toHaveCount(0);
        await page.unroute('**/api/session');
    }
});

test('the sign-in page stays put while /api/session fails, taking the failure for no one signed in', async ({
    page,
}) => {
    const asked: string[] = [];
    page.on('request', (request) => {
        const path = new URL(request.url()).pathname;

        if (path.startsWith('/api/')) {
            asked.push(`${request.method()} ${path}`);
        }
    });
    await page.route('**/api/session', (route) =>
        route.fulfill({
            status: 503,
            json: { message: 'Service Unavailable' },
        }),
    );

    await page.goto('/login');

    await expect(page.getByLabel('Work email')).toBeVisible();
    await expect(page.getByText('Service Unavailable')).toHaveCount(0);
    await expect(page).toHaveURL(/\/login$/);
    expect(asked.filter((request) => request === 'GET /api/session')).toEqual([
        'GET /api/session',
        'GET /api/session',
    ]);
    expect(asked).not.toContain('GET /api/dashboard');
});

/** The consent page for a handle whose answer is stubbed: what Lanyard would show for it. */
async function openConsent(page: Page, shown: object): Promise<void> {
    await page.route('**/oauth/interactions/consent/handle', (route) =>
        route.fulfill({
            json: {
                kind: 'consent',
                status: 200,
                app: null,
                scopes: [],
                ...shown,
            },
        }),
    );

    await page.goto('/interaction/consent?handle=handle');
}

test('the consent page keeps a long app name inside the button that continues to it', async ({
    page,
}) => {
    // An app's name is free text: it may be one word too long for its line.
    for (const app of ['Acme Desktop Sync', 'AcmeDesktopSynchronizer']) {
        await openConsent(page, {
            client: { name: app, host: null },
            redirectHost: '127.0.0.1',
            loopback: true,
            continue: true,
        });

        for (const width of [375, 1280]) {
            await page.setViewportSize({ width, height: 740 });

            for (const name of ['Cancel', `Continue to ${app}`]) {
                // The label is the paper colour: what spills past its fill can't be read.
                const spills = await page
                    .getByRole('button', { name })
                    .evaluate((button) => {
                        const label = document.createRange();
                        label.selectNodeContents(button);
                        const text = label.getBoundingClientRect();
                        const box = button.getBoundingClientRect();

                        return (
                            text.left < box.left ||
                            text.right > box.right ||
                            text.top < box.top ||
                            text.bottom > box.bottom
                        );
                    });
                expect(spills, `${name} at ${width} px`).toBe(false);
            }
            await expectSignInParts(page);
        }
    }
});

test('on a phone the consent page breaks a host too long for its line only after a hyphen or dot', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await openConsent(page, {
        client: { name: 'App T', host: 'test-relying-party.test' },
        redirectHost: 'test-relying-party.test',
        loopback: false,
        continue: false,
    });
    await expect(page.locator('main dd')).toHaveCount(2);

    const lines = await page.locator('main dd').evaluateAll(async (hosts) => {
        await document.fonts.ready;

        return hosts.map((host) => {
            const text = host.firstChild as Text;
            const letter = document.createRange();
            const byTop = new Map<number, string>();
            for (let at = 0; at < text.length; at++) {
                letter.setStart(text, at);
                letter.setEnd(text, at + 1);
                const box = letter.getBoundingClientRect();
                // The template's spaces around the host collapse to nothing.
                if (box.width > 0) {
                    const top = Math.round(box.top);
                    byTop.set(top, (byTop.get(top) ?? '') + text.data[at]);
                }
            }

            return [...byTop.values()];
        });
    });
    expect(lines).toEqual([
        ['test-relying-', 'party.test'],
        ['test-relying-', 'party.test'],
    ]);
});
