import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { ALICE, APP_A, IDP, artisan, logOutOfIdp, signInOnIdp } from './sso';

/**
 * Reports in the console, a test a tab, read by Two-Factor User, a
 * break-glass owner (as in console-shell.spec.ts). Someone the spec makes
 * with an authenticator app counts once more among those with a second
 * factor and those with an authenticator app; someone it makes who has
 * never signed in is an inactive account and Two-Factor User, just signed
 * in, isn't; and app A, where they then sign in, shows someone active in
 * the last 30 days. Other specs sign in at app A too, so that count is
 * read as at least one, not compared. The people it makes go again
 * afterwards.
 */
test.describe.configure({ mode: 'serial' });

const RUN = randomUUID().slice(0, 8);
const ADMIN = 'Two-Factor User';
const EMAILS: string[] = [];

let page: Page;

/** Someone with an account the factory made, never signed in; an authenticator app with withApp. */
function makePerson(name: string, withApp = false): void {
    const email = `reports-${RUN}-${EMAILS.length}@keyring.test`;
    EMAILS.push(email);
    artisan(
        'idp',
        'tinker',
        '--execute',
        `$user = App\\Models\\User::factory()->create(['name' => '${name}', 'email' => '${email}']);` +
            (withApp
                ? `Keyring\\Models\\Authenticator::factory()->totp()->for($user, 'authenticatable')->create();`
                : ''),
    );
}

/** A bar's count and whole, from the words beside it: "4 of 7 people (57%)". */
async function share(label: string): Promise<[number, number]> {
    const words = await page
        .locator('[data-report-bar]')
        .filter({ hasText: label })
        .textContent();
    const [, count, total] =
        words?.match(/(\d+) of (\d+) (?:person|people) \(\d+%\)/) ?? [];
    expect(count, `${label}: ${words}`).toBeDefined();

    return [Number(count), Number(total)];
}

test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await page.goto(`${IDP}/login`);
    await signInOnIdp(page, ALICE);
    await expect(page).toHaveURL(`${IDP}/dashboard`);
    artisan(
        'idp',
        'lanyard:break-glass',
        ALICE.email,
        '--reason=Reading the reports',
    );
});

test.afterAll(async () => {
    artisan(
        'idp',
        'tinker',
        '--execute',
        `App\\Models\\User::query()->whereIn('email', ${JSON.stringify(EMAILS)})->get()->each->delete();`,
    );
    // Revoking ends the activation; then the eligibility bin/sso-demo
    // grants goes back, for the specs after.
    artisan('idp', 'lanyard:admin', 'revoke', ALICE.email, 'owner');
    artisan('idp', 'lanyard:admin', 'grant', ALICE.email, 'owner');
    await logOutOfIdp(page, ADMIN);
    await page.close();
});

test('MFA adoption counts someone with an authenticator app among those with a second factor, and by kind', async () => {
    await page.goto(`${IDP}/admin`);
    await page.getByRole('link', { name: 'Reports', exact: true }).click();
    await expect(
        page.getByRole('heading', { level: 1, name: 'Reports' }),
    ).toBeVisible();
    await expect(
        page
            .getByRole('navigation', { name: 'Reports sections' })
            .getByRole('link', { name: 'MFA adoption' }),
    ).toHaveAttribute('aria-current', 'page');
    const [secured, everyone] = await share('With a second factor or passkey');
    const [withApp] = await share('Authenticator app');

    makePerson(`Report App ${RUN}`, true);
    await page.reload();
    await expect(
        page.getByRole('heading', { level: 1, name: 'Reports' }),
    ).toBeVisible();

    expect(await share('With a second factor or passkey')).toEqual([
        secured + 1,
        everyone + 1,
    ]);
    expect(await share('Authenticator app')).toEqual([
        withApp + 1,
        everyone + 1,
    ]);
});

test('Inactive accounts lists someone who has never signed in, not someone who just did, and says how long each source keeps its times', async () => {
    const quiet = `Report Quiet ${RUN}`;
    makePerson(quiet);

    await page
        .getByRole('navigation', { name: 'Reports sections' })
        .getByRole('link', { name: 'Inactive accounts' })
        .click();
    await expect(page).toHaveURL(`${IDP}/admin/reports?tab=inactive`);

    const accounts = page.getByRole('region', { name: 'Inactive accounts' });
    await expect(
        accounts.getByRole('row').filter({ hasText: quiet }),
    ).toContainText('Never');
    await expect(
        accounts.getByRole('row').filter({ hasText: ADMIN }),
    ).toHaveCount(0);
    await expect(
        page.getByText(/Keyring’s security log keeps for \d+ days/),
    ).toBeVisible();
});

test('App usage shows app A, where Two-Factor User has just signed in, with someone active in the last 30 days', async () => {
    // Signed in at the IdP already, so app A signs them in without a form.
    await page.goto(APP_A);
    await expect(page).toHaveURL(`${APP_A}/`);
    await expect(page.getByTestId('name')).toHaveText(ADMIN);

    await page.goto(`${IDP}/admin/reports`);
    await page
        .getByRole('navigation', { name: 'Reports sections' })
        .getByRole('link', { name: 'App usage' })
        .click();
    await expect(page).toHaveURL(`${IDP}/admin/reports?tab=apps`);

    const appA = page
        .getByRole('region', { name: 'App usage' })
        .getByRole('row')
        .filter({ hasText: 'App A' });
    await expect(appA).toContainText(
        /[1-9]\d* of \d+ (?:person|people) \(\d+%\)/,
    );
    await expect(appA).not.toContainText('Never');
    await expect(page.getByText(/one with an ID token/)).toBeVisible();
});
