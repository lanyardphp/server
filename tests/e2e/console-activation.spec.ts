import { expect, test, type Page } from '@playwright/test';
import {
    ALICE,
    IDP,
    answerChallenge,
    artisan,
    logOutOfIdp,
    serverNow,
    signInOnIdp,
    travel,
} from './sso';

/**
 * Taking an admin role in the console, never from the shell: Two-Factor
 * User, whom bin/sso-demo makes eligible to be an owner, is sent from
 * /admin to the activation page, which wants a reason and a verification
 * from the last five minutes. An hour's activation shows in the header with
 * its end; one for 15 minutes ends on its own, and the console sends them
 * back to the page, with the ended row in Activity. The last test ends the
 * role it took with "End now".
 */
test.describe.configure({ mode: 'serial' });

let page: Page;

const form = () => page.getByRole('form', { name: 'Activate a role' });
const roles = () => page.getByRole('list', { name: 'Your admin roles' });
const activity = () =>
    page.getByRole('group', { name: 'Activity, newest first' });
const toasts = () => page.getByRole('region', { name: /^Notifications/ });

async function activateOwner(duration: string, reason: string): Promise<void> {
    await form().getByLabel('Role', { exact: true }).selectOption('Owner');
    await form().getByLabel('For', { exact: true }).selectOption(duration);
    await form().getByLabel('Reason', { exact: true }).fill(reason);
    await form().getByRole('button', { name: 'Activate' }).click();
    await expect(toasts().getByText('Owner is active.')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await page.goto(`${IDP}/login`);
    await signInOnIdp(page, ALICE);
    await expect(page).toHaveURL(`${IDP}/dashboard`);
});

test.afterAll(async () => {
    // Whatever failed, no activation stays for the specs after: revoking
    // ends it, and the eligibility bin/sso-demo grants goes back.
    artisan('idp', 'lanyard:admin', 'revoke', ALICE.email, 'owner');
    artisan('idp', 'lanyard:admin', 'grant', ALICE.email, 'owner');
    await logOutOfIdp(page, 'Two-Factor User');
    await page.close();
});

test('/admin sends an owner with no role active to the activation page, which refuses an activation without a reason', async () => {
    await page.goto(`${IDP}/admin`);

    await expect(page).toHaveURL(`${IDP}/admin/activate`);
    await expect(
        page.getByRole('heading', { level: 1, name: 'Activate an admin role' }),
    ).toBeVisible();
    // Their one role is chosen already, for an hour.
    await expect(
        form().getByLabel('Role', { exact: true }).locator('option:checked'),
    ).toHaveText('Owner');
    await expect(
        form().getByLabel('For', { exact: true }).locator('option:checked'),
    ).toHaveText('1 hour');

    // The browser asks for one first, and the IdP refuses one of spaces alone.
    const reason = form().getByLabel('Reason', { exact: true });
    await form().getByRole('button', { name: 'Activate' }).click();
    expect(
        await reason.evaluate(
            (input: HTMLInputElement) => input.validity.valueMissing,
        ),
    ).toBe(true);
    await reason.fill('   ');
    await form().getByRole('button', { name: 'Activate' }).click();

    await expect(
        form().getByText('The reason field is required.'),
    ).toBeVisible();
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    await expect(roles().getByText('Not active')).toBeVisible();
});

test('taking a role without the XSRF token is refused with a 419 and takes nothing', async () => {
    const role = await form().getByLabel('Role', { exact: true }).inputValue();

    // The browser's cookies, without the header the app sends from them.
    const answer = await page.request.post(`${IDP}/api/admin/activate`, {
        headers: { Accept: 'application/json' },
        data: { role, minutes: 60, reason: 'Without the token' },
    });

    expect(answer.status()).toBe(419);
    await page.reload();
    await expect(roles().getByText('Not active')).toBeVisible();
});

test('six minutes on, the page asks them to confirm it’s them, then comes back', async () => {
    travel(6 * 60);

    await page.goto(`${IDP}/admin/activate`);
    await answerChallenge(page, ALICE);

    await expect(page).toHaveURL(`${IDP}/admin/activate`);
    await expect(form()).toBeVisible();
});

test('an hour as owner shows in the header with its end, and the console opens', async () => {
    await activateOwner('1 hour', 'Looking after the console');

    await expect(page.getByText(/^Owner · until \d\d:\d\d$/)).toBeVisible();
    const context = await page.request.get(`${IDP}/api/admin/context`);
    const until = Date.parse((await context.json()).adminRoles[0].activeUntil);
    expect(Math.abs(until - (serverNow() + 60 * 60_000))).toBeLessThan(60_000);
    await page
        .getByRole('navigation', { name: 'Admin' })
        .getByRole('link', { name: 'Overview' })
        .click();
    await expect(page).toHaveURL(`${IDP}/admin`);
    await expect(
        page.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();
});

test('15 minutes as owner end on their own: 16 minutes on, after confirming it’s them, the console sends them back to the page, and Activity has the ended row', async () => {
    await page.goto(`${IDP}/admin/activate`);
    await activateOwner('15 minutes', 'A quick look');
    travel(16 * 60);

    await page.goto(`${IDP}/admin`);
    await answerChallenge(page, ALICE);

    await expect(page).toHaveURL(`${IDP}/admin/activate`);
    await expect(roles().getByText('Not active')).toBeVisible();
    await expect(page.getByText(/^Owner · until/)).toBeHidden();

    await activateOwner('1 hour', 'Reading the activity');
    await page.goto(`${IDP}/admin/activity`);
    await expect(activity()).toContainText(
        'Admin role ended · Two-Factor User · owner',
    );
    await expect(activity()).toContainText(
        'Admin role activated · Two-Factor User · owner',
    );
});

test('the header’s tag leads from any console page back to the page with “End now”, which the nav leaves unmarked', async () => {
    await page.goto(`${IDP}/admin/activity`);
    await page
        .getByRole('link', {
            name: /^Owner · until \d\d:\d\d, your admin roles$/,
        })
        .click();

    await expect(page).toHaveURL(`${IDP}/admin/activate`);
    await expect(
        roles().getByRole('button', { name: 'End now' }),
    ).toBeVisible();
    await expect(
        page
            .getByRole('navigation', { name: 'Admin' })
            .locator('[aria-current]'),
    ).toHaveCount(0);
});

test('“End now” says what ending the role does, then ends it and the console closes', async () => {
    await page.goto(`${IDP}/admin/activate`);
    await roles().getByRole('button', { name: 'End now' }).click();
    const dialog = page.getByRole('dialog', { name: 'End Owner now?' });
    await expect(dialog).toContainText(
        'the console closes while none of your roles is active',
    );

    await dialog.getByRole('button', { name: 'End Owner' }).click();

    await expect(
        toasts().getByText('Owner is no longer active.'),
    ).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(roles().getByText('Not active')).toBeVisible();
    await expect(page.getByText(/^Owner · until/)).toBeHidden();
    await expect(
        page.getByRole('navigation', { name: 'Admin' }).getByRole('link'),
    ).toHaveCount(0);
});
