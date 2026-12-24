import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
    ALICE,
    APP_A,
    IDP,
    SECOND,
    THIRD,
    answerChallenge,
    expectSignedOut,
    signInOnApp,
    signInOnIdp,
    travel,
} from './sso';

/**
 * The console from end to end, every change made in it. Third User, in
 * Staff, signs in at app A. Two-Factor User, whom bin/sso-demo makes
 * eligible to be an owner, activates Owner for an hour with a reason,
 * registers an app and gives it to Staff, and reviews Staff, removing
 * Third User, whom app A then turns away. They let Second User take access
 * admin for Staff, which Second User activates for 15 minutes; 16 minutes
 * on, Second User confirms it's them and is sent to activate a role again.
 * The owner raises app A's minimum level to aal2 and applies it now, and
 * Second User signs in at app A at aal2; the owner offboards Second User,
 * whose session at app A ends, and rotates the signing keys, which the
 * JWKS follows. Activity has each step's rows in the order of the steps,
 * and the owner ends their activation last. The owner confirms it's them
 * whenever the console asks.
 *
 * Nothing here is undone: it runs after every other spec
 * (playwright.sso.config.ts), and each run starts from a fresh seed.
 */
test.describe.configure({ mode: 'serial' });

const RUN = randomUUID().slice(0, 8);
const PAYROLL = `Payroll ${RUN}`;
const ADMIN = 'Two-Factor User';

let page: Page;
let second: Page;
let third: Page;

const toasts = (on: Page) => on.getByRole('region', { name: /^Notifications/ });

/**
 * Do something in the console as the owner, confirming it's them first
 * when the IdP asks (every page wants a verification from the last 15
 * minutes, some changes one from the last five), then again on the page
 * the confirmation comes back to.
 */
async function asOwner(
    action: () => Promise<unknown>,
    done: Locator,
): Promise<void> {
    const asked = page.getByRole('heading', { name: 'Confirm it’s you' });

    await action();
    await expect(asked.or(done).first()).toBeVisible();

    if (await asked.isVisible()) {
        await answerChallenge(page, ALICE);
        await action();
    }

    await expect(done).toBeVisible();
}

/** A console page, opened by the owner. */
async function open(path: string, heading: string): Promise<void> {
    await asOwner(
        () => page.goto(`${IDP}${path}`),
        page.getByRole('heading', { level: 1, name: heading, exact: true }),
    );
}

/** One's own role, taken on the activation page for a while with a reason. */
async function activate(
    on: Page,
    role: string,
    duration: string,
    reason: string,
): Promise<void> {
    const form = on.getByRole('form', { name: 'Activate a role' });
    await form.getByLabel('Role', { exact: true }).selectOption(role);
    await form.getByLabel('For', { exact: true }).selectOption(duration);
    await form.getByLabel('Reason', { exact: true }).fill(reason);
    await form.getByRole('button', { name: 'Activate' }).click();
    await expect(toasts(on).getByText(`${role} is active.`)).toBeVisible();
}

/** The kids the IdP publishes now. */
async function published(): Promise<string[]> {
    const response = await page.request.get(`${IDP}/oauth/jwks`);
    expect(response.ok()).toBe(true);

    return ((await response.json()).keys as { kid: string }[]).map(
        (key) => key.kid,
    );
}

/** The kid of the key Signing keys shows in this state. */
async function kidIn(state: 'Current' | 'Next'): Promise<string> {
    const row = page
        .getByRole('region', { name: 'Signing keys', exact: true })
        .locator('tbody tr')
        .filter({ has: page.getByText(state, { exact: true }) });
    await expect(row).toHaveCount(1);

    return (await row.locator('td').first().textContent()) ?? '';
}

test.beforeAll(async ({ browser }) => {
    // An hour on, as long as relying parties may cache the JWKS: the key
    // that's next when the owner rotates was published at least that long
    // before, whatever ran first, so the console lets them.
    travel(61 * 60);
    page = await browser.newPage();
    second = await browser.newPage();
    third = await browser.newPage();
});

test.afterAll(async () => {
    await page.close();
    await second.close();
    await third.close();
});

test('Third User, in Staff, signs in at app A', async () => {
    await signInOnApp(third, APP_A, THIRD);

    await expect(third.getByTestId('name')).toHaveText('Third User');
});

test('the owner activates Owner for an hour with a reason', async () => {
    await page.goto(`${IDP}/login`);
    await signInOnIdp(page, ALICE);
    await expect(page).toHaveURL(`${IDP}/dashboard`);

    await page.goto(`${IDP}/admin`);
    await expect(page).toHaveURL(`${IDP}/admin/activate`);
    await activate(page, 'Owner', '1 hour', 'Setting up payroll');

    await expect(page.getByText(/^Owner · until \d\d:\d\d$/)).toBeVisible();
});

test('the owner registers an app and gives it to Staff', async () => {
    await open('/admin/apps', 'Apps');
    await page.getByRole('link', { name: 'Add app' }).click();
    await page.getByLabel('Name').fill(PAYROLL);
    await page
        .getByLabel('Redirect URIs')
        .fill('https://payroll.example/callback');
    await page.getByRole('button', { name: 'Register app' }).click();
    await expect(
        page.getByRole('heading', {
            level: 1,
            name: `${PAYROLL} is registered`,
        }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Done' }).click();

    await page.getByRole('link', { name: 'Give access' }).click();
    const group = page.getByRole('form', { name: 'Give a group access' });
    await group.getByLabel('Group').selectOption({ label: 'Staff' });
    await group.getByRole('button', { name: 'Give access' }).click();

    await expect(
        toasts(page).getByText(`Staff may use ${PAYROLL}.`),
    ).toBeVisible();
    await expect(
        page
            .getByRole('region', { name: 'Who has access' })
            .getByRole('listitem')
            .filter({ hasText: 'Staff' }),
    ).toContainText('group');
});

test('the owner reviews Staff and removes Third User, whom app A then turns away', async () => {
    await open('/admin/groups', 'Groups');
    await page
        .getByRole('region', { name: 'Groups', exact: true })
        .getByRole('link', { name: 'Staff', exact: true })
        .click();
    await page.getByRole('button', { name: 'Start a review…' }).click();
    await page
        .getByRole('dialog', { name: 'Review Staff?' })
        .getByRole('button', { name: 'Start review' })
        .click();
    await expect(
        page.getByRole('heading', { level: 1, name: 'Review of Staff' }),
    ).toBeVisible();

    await page
        .getByRole('region', { name: 'People to review' })
        .getByRole('row')
        .filter({ hasText: 'Third User' })
        .getByRole('button', { name: 'Remove… Third User' })
        .click();
    const removing = page.getByRole('dialog', {
        name: 'Remove Third User from Staff?',
    });
    await removing.getByLabel('Reason').fill('Moved to another team');
    await removing.getByRole('button', { name: 'Remove from Staff' }).click();
    await expect(
        toasts(page).getByText('Third User is removed from Staff.'),
    ).toBeVisible();

    await expectSignedOut(third, APP_A);
    await third.getByRole('link', { name: 'Sign in' }).click();
    await expect(
        third.getByRole('heading', { name: 'You can’t use App A' }),
    ).toBeVisible();
});

test('the owner lets Second User take access admin for Staff, which Second User activates for 15 minutes', async () => {
    await open('/admin/roles', 'Admin roles');
    const grant = page.getByRole('form', { name: 'Grant a role' });
    await grant.getByLabel('Email').fill(SECOND.email);
    await grant
        .getByLabel('Role', { exact: true })
        .selectOption('Access admin');
    await grant.getByLabel('Over', { exact: true }).selectOption('Staff');
    await grant.getByRole('button', { name: 'Grant role' }).click();
    await expect(
        toasts(page).getByText('Second User may take Access admin for Staff.'),
    ).toBeVisible();

    await second.goto(`${IDP}/login`);
    await signInOnIdp(second, SECOND);
    await expect(second).toHaveURL(`${IDP}/dashboard`);
    await second.goto(`${IDP}/admin`);
    await expect(second).toHaveURL(`${IDP}/admin/activate`);
    await activate(
        second,
        'Access admin for Staff',
        '15 minutes',
        'Looking after Staff',
    );
});

test('16 minutes on, Second User confirms it’s them and lands on the activation page, their role ended', async () => {
    travel(16 * 60);

    await second.goto(`${IDP}/admin`);
    await answerChallenge(second, SECOND);

    await expect(second).toHaveURL(`${IDP}/admin/activate`);
    await expect(
        second
            .getByRole('list', { name: 'Your admin roles' })
            .getByText('Not active'),
    ).toBeVisible();
});

test('the owner raises app A’s minimum level to aal2 and applies it now, and Second User signs in at app A at aal2', async () => {
    await open('/admin/apps', 'Apps');
    await page
        .getByRole('region', { name: 'Apps', exact: true })
        .getByRole('link', { name: 'App A', exact: true })
        .click();
    await page
        .getByRole('navigation', { name: 'App A sections' })
        .getByRole('link', { name: 'Sign-in' })
        .click();
    await page.getByLabel('Minimum level').selectOption('aal2');
    await page.getByRole('checkbox', { name: 'Apply now' }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(
        toasts(page).getByText(/^Saved, and .+ signed out of App A\.$/),
    ).toBeVisible();

    // App A signs someone with an IdP session in silently.
    await second.goto(APP_A);

    await expect(second).toHaveURL(`${APP_A}/`);
    await expect(second.getByTestId('name')).toHaveText('Second User');
    await expect(second.getByTestId('acr')).toHaveText('aal2');
});

test('the owner offboards Second User, whose session at app A ends', async () => {
    await open('/admin/people', 'People');
    await page.getByLabel('Search people').fill(SECOND.email);
    await page.getByRole('button', { name: 'Search' }).click();
    await page
        .getByRole('region', { name: 'People', exact: true })
        .getByRole('link', { name: 'Second User' })
        .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Second User',
    );

    await asOwner(async () => {
        await page
            .getByRole('region', { name: 'Offboard Second User' })
            .getByRole('button', { name: 'Offboard…' })
            .click();
        const dialog = page.getByRole('dialog', {
            name: 'Offboard Second User?',
        });
        await dialog.getByLabel('Reason').fill('Left the company');
        await dialog
            .getByRole('button', { name: 'Offboard Second User' })
            .click();
    }, toasts(page).getByText('Second User is offboarded and can’t sign in.'));

    await expectSignedOut(second, APP_A);
});

test('the owner rotates the signing keys, and the JWKS gains a key and keeps the one retired', async () => {
    await open('/admin/keys', 'Signing keys');
    const current = await kidIn('Current');
    const next = await kidIn('Next');
    const before = await published();

    await page.getByRole('button', { name: 'Rotate keys…' }).click();
    const dialog = page.getByRole('dialog', {
        name: 'Rotate the signing keys?',
    });
    await dialog.getByRole('button', { name: 'Rotate keys' }).click();
    await expect(dialog).toBeHidden();

    await expect.poll(() => kidIn('Current')).toBe(next);
    const after = await published();
    expect(after).toContain(current);
    expect(after.filter((kid) => !before.includes(kid))).toEqual([
        await kidIn('Next'),
    ]);
});

test('Activity has each step’s rows, each after the step before’s, the role that ended and the minimum applied now among them', async () => {
    await open('/admin/activity', 'Activity');
    const activity = page.getByRole('group', {
        name: 'Activity, newest first',
    });
    await expect(activity).toContainText(`Signing key rotated · by ${ADMIN}`);
    const rows = (
        await activity.getByRole('listitem').allTextContents()
    ).reverse();

    // Oldest first, from Third User's sign in, which no other spec has.
    let after = rows.findIndex((row) =>
        row.includes('Signed in · Third User · App A'),
    );
    expect(after).toBeGreaterThanOrEqual(0);
    for (const step of [
        [`Admin role activated · ${ADMIN} · owner`],
        [`App registered · ${PAYROLL} · by ${ADMIN}`],
        [`Assigned · ${PAYROLL} · Staff · by ${ADMIN}`],
        [`Review started · Staff · by ${ADMIN}`],
        [
            `Review decided · Third User · Staff · remove · by ${ADMIN}`,
            `Member removed · Third User · Staff · by ${ADMIN}`,
            'Logout token delivered · Third User · App A',
        ],
        [
            `Admin role granted · Second User · Staff · access-admin · by ${ADMIN}`,
        ],
        ['Admin role activated · Second User · Staff · access-admin'],
        ['Admin role ended · Second User · Staff · access-admin'],
        [`App minimum set · App A · aal2 · by ${ADMIN}`],
        [`Minimum applied now · App A · aal2 · by ${ADMIN}`],
        ['Signed in · Second User · App A · aal2'],
        [
            `Person offboarded · Second User · by ${ADMIN}`,
            `Member removed · Second User · Staff · by ${ADMIN}`,
            'Logout token delivered · Second User · App A',
        ],
        [`Signing key rotated · by ${ADMIN}`],
    ]) {
        const found = step.map((line) =>
            rows.findIndex((row, index) => index > after && row.includes(line)),
        );
        step.forEach((line, n) =>
            expect(found[n], `${line}, after ${rows[after]}`).toBeGreaterThan(
                after,
            ),
        );
        after = Math.max(...found);
    }
});

test('the owner ends their activation last, and the console closes', async () => {
    await open('/admin/activate', 'Activate an admin role');
    await page
        .getByRole('list', { name: 'Your admin roles' })
        .getByRole('button', { name: 'End now' })
        .click();
    await page
        .getByRole('dialog', { name: 'End Owner now?' })
        .getByRole('button', { name: 'End Owner' })
        .click();

    await expect(
        toasts(page).getByText('Owner is no longer active.'),
    ).toBeVisible();
    await expect(
        page.getByRole('navigation', { name: 'Admin' }).getByRole('link'),
    ).toHaveCount(0);
});
