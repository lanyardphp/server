import { expect, test, type Page } from '@playwright/test';
import { ALICE, IDP, SECOND, artisan, logOutOfIdp, signInOnIdp } from './sso';

/**
 * Admin roles in the console. Two-Factor User, a break-glass owner (as in
 * console-shell.spec.ts), finds the page under Settings, lets Second User
 * take access admin over Staff, sees the role listed, and revokes it:
 * Activity has both, by them.
 */
test.describe.configure({ mode: 'serial' });

const ADMIN = 'Two-Factor User';

let page: Page;

const form = () => page.getByRole('form', { name: 'Grant a role' });
const roles = () =>
    page.getByRole('region', { name: 'Admin roles', exact: true });
const seconds = () =>
    roles().getByRole('row').filter({ hasText: SECOND.email });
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
        '--reason=Looking after admin roles',
    );
});

test.afterAll(async () => {
    // Whatever failed, Second User is no admin for the specs after.
    artisan(
        'idp',
        'lanyard:admin',
        'revoke',
        SECOND.email,
        'access-admin',
        '--group=staff',
    );
    // Revoking ends the activation; then the eligibility bin/sso-demo
    // grants goes back, for the specs after.
    artisan('idp', 'lanyard:admin', 'revoke', ALICE.email, 'owner');
    artisan('idp', 'lanyard:admin', 'grant', ALICE.email, 'owner');
    await logOutOfIdp(page, ADMIN);
    await page.close();
});

test('an owner finds Admin roles under Settings, with their own role and nothing to change on it', async () => {
    await page.goto(`${IDP}/admin`);
    const nav = page.getByRole('navigation', { name: 'Admin' });
    await nav.getByRole('link', { name: 'Admin roles' }).click();

    await expect(page).toHaveURL(`${IDP}/admin/roles`);
    await expect(
        page.getByRole('heading', { level: 1, name: 'Admin roles' }),
    ).toBeVisible();
    await expect(
        nav.getByRole('link', { name: 'Admin roles' }),
    ).toHaveAttribute('aria-current', 'page');
    const own = roles().getByRole('row').filter({ hasText: ALICE.email });
    await expect(own).toContainText('Owner');
    await expect(own).toContainText('Active until');
    await expect(own.getByRole('button')).toHaveCount(0);
});

test('an owner lets Second User take access admin over Staff, sees it listed and revokes it, each in Activity', async () => {
    await page.goto(`${IDP}/admin/roles`);
    await expect(seconds()).toHaveCount(0);

    await form().getByLabel('Email').fill(SECOND.email);
    await form()
        .getByLabel('Role', { exact: true })
        .selectOption('Access admin');
    await form().getByLabel('Over', { exact: true }).selectOption('Staff');
    await form().getByRole('button', { name: 'Grant role' }).click();

    await expect(
        toasts().getByText('Second User may take Access admin for Staff.'),
    ).toBeVisible();
    await expect(seconds()).toHaveCount(1);
    await expect(seconds()).toContainText('Access admin');
    await expect(seconds()).toContainText('Staff');
    await expect(seconds()).toContainText('Not active');
    await expect(
        seconds().getByRole('button', { name: /^End now/ }),
    ).toHaveCount(0);

    await seconds()
        .getByRole('button', { name: 'Revoke… Second User' })
        .click();
    const dialog = page.getByRole('dialog', {
        name: 'Revoke Access admin for Staff from Second User?',
    });
    await dialog.getByRole('button', { name: 'Revoke role' }).click();

    await expect(dialog).toBeHidden();
    await expect(
        toasts().getByText(
            'Second User may no longer take Access admin for Staff.',
        ),
    ).toBeVisible();
    await expect(seconds()).toHaveCount(0);

    await page.goto(`${IDP}/admin/activity`);
    const activity = page.getByRole('group', {
        name: 'Activity, newest first',
    });
    await expect(activity).toContainText(
        `Admin role revoked · Second User · Staff · access-admin · by ${ADMIN}`,
    );
    await expect(activity).toContainText(
        `Admin role granted · Second User · Staff · access-admin · by ${ADMIN}`,
    );
});
