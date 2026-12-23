import { expect, test, type Page } from '@playwright/test';
import { ALICE, IDP, artisan, logOutOfIdp, signInOnIdp } from './sso';

/**
 * Access reviews in the console. Two-Factor User, a break-glass owner (as
 * in console-shell.spec.ts), reviews Staff from its page: they remove Demo
 * User with a reason, keep Second User and can't decide on their own
 * access. Activity has the start, each decision and the removal, by them;
 * "Review again" starts a new review of Staff without Demo User.
 */
test.describe.configure({ mode: 'serial' });

const ADMIN = 'Two-Factor User';

let page: Page;

const people = () => page.getByRole('region', { name: 'People to review' });
const rowOf = (name: string) =>
    people().getByRole('row').filter({ hasText: name });
const toasts = () => page.getByRole('region', { name: /^Notifications/ });

test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await page.goto(`${IDP}/login`);
    await signInOnIdp(page, ALICE);
    await expect(page).toHaveURL(`${IDP}/dashboard`);
    artisan(
        'idp',
        'lanyard:break-glass',
        ALICE.email,
        '--reason=Reviewing Staff',
    );
});

test.afterAll(async () => {
    // Whatever failed, Demo User is in Staff again for the specs after.
    artisan('idp', 'lanyard:member', 'add', 'staff', 'demo@keyring.test');
    // Revoking ends the activation; then the eligibility bin/sso-demo
    // grants goes back, for the specs after.
    artisan('idp', 'lanyard:admin', 'revoke', ALICE.email, 'owner');
    artisan('idp', 'lanyard:admin', 'grant', ALICE.email, 'owner');
    await logOutOfIdp(page, ADMIN);
    await page.close();
});

test('an owner reviews Staff from its page, removes Demo User with a reason and keeps Second User, each in Activity', async () => {
    await page.goto(`${IDP}/admin/groups`);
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
    await expect(
        toasts().getByText('A review of Staff is started.'),
    ).toBeVisible();
    await expect(rowOf(ADMIN)).toContainText('Waiting');
    await expect(rowOf(ADMIN).getByRole('button')).toHaveCount(0);

    await rowOf('Demo User')
        .getByRole('button', { name: 'Remove… Demo User' })
        .click();
    const removing = page.getByRole('dialog', {
        name: 'Remove Demo User from Staff?',
    });
    await removing.getByLabel('Reason').fill('Left the team');
    await removing.getByRole('button', { name: 'Remove from Staff' }).click();
    await expect(removing).toBeHidden();
    await expect(
        toasts().getByText('Demo User is removed from Staff.'),
    ).toBeVisible();
    await expect(rowOf('Demo User')).toContainText(`Removed by ${ADMIN}`);

    await rowOf('Second User')
        .getByRole('button', { name: 'Keep Second User' })
        .click();
    await expect(toasts().getByText('Second User is kept.')).toBeVisible();
    await expect(rowOf('Second User')).toContainText(`Kept by ${ADMIN}`);

    await page
        .getByRole('navigation', { name: 'Admin' })
        .getByRole('link', { name: 'Reviews' })
        .click();
    await expect(
        page.getByRole('heading', { level: 1, name: 'Reviews' }),
    ).toBeVisible();
    await expect(
        page
            .getByRole('region', { name: 'Reviews', exact: true })
            .getByRole('row')
            .nth(1),
    ).toContainText('Staff');

    await page.goto(`${IDP}/admin/activity?kind=access`);
    const activity = page.getByRole('group', {
        name: 'Activity, newest first',
    });
    for (const line of [
        `Review decided · Second User · Staff · keep · by ${ADMIN}`,
        `Member removed · Demo User · Staff · by ${ADMIN}`,
        `Review decided · Demo User · Staff · remove · by ${ADMIN}`,
        `Review started · Staff · by ${ADMIN}`,
    ]) {
        await expect(activity).toContainText(line);
    }
});

test('“Review again” starts a new review of Staff, without Demo User', async () => {
    await page.goto(`${IDP}/admin/reviews`);
    await page
        .getByRole('region', { name: 'Reviews', exact: true })
        .getByRole('link', { name: 'Staff', exact: true })
        .first()
        .click();
    await expect(rowOf('Demo User')).toContainText(`Removed by ${ADMIN}`);
    const reviewed = page.url();

    await page.getByRole('button', { name: 'Review again…' }).click();
    await page
        .getByRole('dialog', { name: 'Review Staff?' })
        .getByRole('button', { name: 'Start review' })
        .click();

    await expect(page).not.toHaveURL(reviewed);
    await expect(page).toHaveURL(/\/admin\/reviews\/\d+$/);
    await expect(
        rowOf('Second User').getByRole('button', { name: 'Keep Second User' }),
    ).toBeVisible();
    await expect(rowOf(ADMIN)).toContainText('Waiting');
    await expect(rowOf('Demo User')).toHaveCount(0);
});
