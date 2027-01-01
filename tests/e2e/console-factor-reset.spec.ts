import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { ALICE, IDP, artisan, logOutOfIdp, signInOnIdp } from './sso';

/**
 * Resetting sign-in methods in the console. Two-Factor User, a break-glass
 * owner (as in console-shell.spec.ts), resets them for someone this spec
 * makes with an authenticator app and recovery codes, so no seeded person
 * changes: their page then lists the password alone, Activity has the
 * reset by the owner, and the person signs in with the password and is
 * asked to add a second factor. The person goes again afterwards.
 */
test.describe.configure({ mode: 'serial' });

const ADMIN = 'Two-Factor User';
const RUN = randomUUID().slice(0, 8);
const PERSON = {
    name: `Lost Phone ${RUN}`,
    email: `factor-reset-${RUN}@keyring.test`,
    password: 'password',
};

let page: Page;
let person: Page;
let personId: string;

test.beforeAll(async ({ browser }) => {
    personId = artisan(
        'idp',
        'tinker',
        '--execute',
        `$user = App\\Models\\User::factory()->create(['name' => '${PERSON.name}', 'email' => '${PERSON.email}', 'password' => '${PERSON.password}']);` +
            `Keyring\\Models\\Authenticator::factory()->totp()->default()->for($user, 'authenticatable')->create();` +
            `Keyring\\Models\\Authenticator::factory()->recoveryCodes()->for($user, 'authenticatable')->create();` +
            `echo $user->id;`,
    ).trim();

    page = await browser.newPage();
    person = await browser.newPage();
    await page.goto(`${IDP}/login`);
    await signInOnIdp(page, ALICE);
    await expect(page).toHaveURL(`${IDP}/dashboard`);
    artisan(
        'idp',
        'lanyard:break-glass',
        ALICE.email,
        '--reason=Someone lost their phone',
    );
});

test.afterAll(async () => {
    artisan(
        'idp',
        'tinker',
        '--execute',
        `App\\Models\\User::query()->where('email', '${PERSON.email}')->get()->each->delete();`,
    );
    // Revoking ends the activation; then the eligibility the seed
    // grants goes back, for the specs after.
    artisan('idp', 'lanyard:admin', 'revoke', ALICE.email, 'owner');
    artisan('idp', 'lanyard:admin', 'grant', ALICE.email, 'owner');
    await logOutOfIdp(page, ADMIN);
    await page.close();
    await person.close();
});

test('an owner resets the sign-in methods of someone who lost their phone, in Activity', async () => {
    await page.goto(`${IDP}/admin/people/${personId}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        PERSON.name,
    );
    const methods = page.getByRole('region', {
        name: 'Sign-in methods',
        exact: true,
    });
    await expect(methods).toContainText('Authenticator app');

    await page
        .getByRole('region', { name: `Reset ${PERSON.name}’s sign-in methods` })
        .getByRole('button', { name: 'Reset sign-in methods…' })
        .click();
    const dialog = page.getByRole('dialog', {
        name: `Reset ${PERSON.name}’s sign-in methods?`,
    });
    await dialog.getByLabel('Reason').fill('Lost their phone');
    await dialog.getByRole('button', { name: 'Reset sign-in methods' }).click();

    await expect(
        page
            .getByRole('region', { name: /^Notifications/ })
            .getByText(
                `${PERSON.name}’s sign-in methods are reset. They’re asked to add a second factor when they next sign in.`,
            ),
    ).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(methods.getByRole('listitem')).toHaveText(['Password']);

    await page.goto(`${IDP}/admin/activity?kind=access`);
    await expect(
        page.getByRole('group', { name: 'Activity, newest first' }),
    ).toContainText(
        `Sign-in methods reset · ${PERSON.name} · recovery totp · by ${ADMIN}`,
    );
});

test('they sign in with their password and are asked to add a second factor', async () => {
    await person.goto(`${IDP}/login`);
    await person.getByLabel('Work email').fill(PERSON.email);
    await person.getByRole('button', { name: 'Continue' }).click();
    await person.getByLabel('Password', { exact: true }).fill(PERSON.password);
    await person.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(person).toHaveURL(`${IDP}/settings/security`);
    await expect(
        person.getByRole('alert').filter({
            hasText: 'Add a second factor to carry on',
        }),
    ).toBeVisible();
    await expect(
        person.getByRole('alert').filter({
            hasText: 'Choose a new password to carry on',
        }),
    ).toBeVisible();
});
