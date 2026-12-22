import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
    addVirtualAuthenticator,
    backdateSignInMethods,
    createUser,
    emailedLink,
    emailedLinks,
    enterPasswordToAdd,
    expectAskedForSecondFactor,
    expectSignInParts,
    forgetRateLimits,
    mailSentSoFar,
    signInWithPassword,
    signInWithTwoFactors,
} from './helpers';

test.beforeEach(() => forgetRateLimits());

/**
 * The pages emailed links open. The link carries a token or a signature in
 * its address; the page's button posts it in the body, to an address
 * without it, and only that changes anything.
 */
test('confirms an email change from the pages its links open, then undoes it', async ({
    page,
    browser,
}) => {
    const user = createUser({ twoFactor: true });
    const address = `e2e-${randomUUID()}@keyring.test`;
    await signInWithTwoFactors(page, user);

    await page.goto('/settings/profile');
    const mail = mailSentSoFar();
    await page.getByLabel('New email address').fill(address);
    await page.getByRole('button', { name: 'Send confirmation' }).click();
    await expect(page.getByText(`Changing to ${address}`)).toBeVisible();

    // The second factor is new, so both addresses were sent a link to
    // confirm with: the new one first, then the current one.
    const confirm = await emailedLinks(
        /http:\/\/localhost:\d+\/api\/email-changes\/\w+\/confirm\/\w+/,
        mail,
        2,
    );
    expect(confirm).toHaveLength(2);

    for (const [index, link] of confirm.entries()) {
        await page.goto(link);
        await expect(
            page.getByText(
                'Press the button to confirm this email address change.',
            ),
        ).toBeVisible();
        await expectSignInParts(page);

        const [posted] = await Promise.all([
            page.waitForRequest((request) => request.method() === 'POST'),
            page.getByRole('button', { name: 'Confirm the change' }).click(),
        ]);

        // The token went in the body, not in the address.
        expect(new URL(posted.url()).pathname).toMatch(
            /^\/api\/email-changes\/\w+\/confirm$/,
        );
        expect(posted.postDataJSON()).toEqual({
            token: link.split('/').pop(),
        });

        await expect(page).toHaveURL(/\/dashboard/);
        await expect(
            page.getByText(
                index === 0
                    ? 'Thanks! The change applies once the other address confirms too.'
                    : 'Your email address has been changed.',
            ),
        ).toBeVisible();
    }

    await page.goto('/settings/profile');
    await expect(page.getByText(`Currently ${address}`)).toBeVisible();

    // The old address can still undo it, from a browser that isn't signed in.
    const inbox = await (await browser.newContext()).newPage();
    await inbox.goto(
        await emailedLink(
            /http:\/\/localhost:\d+\/api\/email-changes\/\w+\/revert\/\w+/,
            mail,
        ),
    );
    await expectSignInParts(inbox);
    await inbox
        .getByRole('button', { name: 'This wasn’t me, undo it' })
        .click();

    await expect(inbox).toHaveURL(/\/forgot-password$/);
    await expect(
        inbox.getByText(/Your old email address is back/),
    ).toBeVisible();

    // Undoing signs every session out.
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
});

/**
 * Someone who can't open their old mailbox: a passkey they've had for a
 * while signs the change in its place, so only the new address confirms,
 * and the old one is told, with a link to undo it.
 */
test('changes the email with a passkey, without the current address', async ({
    page,
}) => {
    const user = createUser({ twoFactor: true });
    const address = `e2e-${randomUUID()}@keyring.test`;
    await addVirtualAuthenticator(page);
    await signInWithTwoFactors(page, user);

    await page.goto('/settings/security');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Passkey' }).click();
    await enterPasswordToAdd(page, user.password);
    await expect(
        page
            .getByRole('region', { name: /^Notifications/ })
            .getByText('Sign-in method added.'),
    ).toBeVisible();

    // A month on, as far as Keyring can tell, in the same session.
    backdateSignInMethods(user, 30);

    await page.goto('/settings/profile');
    const mail = mailSentSoFar();
    await page.getByLabel('New email address').fill(address);
    const [sent] = await Promise.all([
        page.waitForRequest((request) =>
            request.url().endsWith('/api/user/email'),
        ),
        page.getByRole('button', { name: 'Confirm with your passkey' }).click(),
    ]);

    expect(sent.postDataJSON()).toMatchObject({
        email: address,
        proof: { factor: 'passkey' },
    });
    await expect(
        page.getByText(
            `Changing to ${address}. Waiting for the new address to confirm.`,
        ),
    ).toBeVisible();
    await expect(
        page.getByText('Your current address needs to confirm too.'),
    ).toHaveCount(0);

    // The current address was told, with its link to undo it, after the
    // new one was sent its link: no link asks it to confirm.
    await emailedLink(
        /http:\/\/localhost:\d+\/api\/email-changes\/\w+\/revert\/\w+/,
        mail,
    );
    const confirm = await emailedLinks(
        /http:\/\/localhost:\d+\/api\/email-changes\/\w+\/confirm\/\w+/,
        mail,
    );
    expect(confirm).toHaveLength(1);

    await page.goto(confirm[0]);
    await page.getByRole('button', { name: 'Confirm the change' }).click();
    await expect(
        page.getByText('Your email address has been changed.'),
    ).toBeVisible();

    await page.goto('/settings/profile');
    await expect(page.getByText(`Currently ${address}`)).toBeVisible();
});

test('signs a device out from the "this wasn\'t me" link in the new sign-in email', async ({
    page,
    browser,
}) => {
    const user = createUser();
    const mail = mailSentSoFar();

    await signInWithPassword(page, user.email, user.password);
    await expectAskedForSecondFactor(page);

    const link = await emailedLink(
        /http:\/\/localhost:\d+\/api\/devices\/\w+\/report\?[^\s"<]+/,
        mail,
    );

    // Opened somewhere else, signed out.
    const inbox = await (await browser.newContext()).newPage();
    await inbox.goto(link);
    await expect(inbox.getByText(/This signs out .+ and every/)).toBeVisible();
    await expectSignInParts(inbox);

    // Opening it did nothing.
    await page.goto('/settings/security');
    await expect(page).toHaveURL(/\/settings\/security/);

    const [posted] = await Promise.all([
        inbox.waitForRequest((request) => request.method() === 'POST'),
        inbox.getByRole('button', { name: 'Sign that device out' }).click(),
    ]);

    expect(new URL(posted.url()).search).toBe('');
    expect(posted.postDataJSON()).toEqual({
        expires: new URL(link).searchParams.get('expires'),
        signature: new URL(link).searchParams.get('signature'),
    });

    await expect(inbox).toHaveURL(/\/login$/);
    await expect(
        inbox.getByText(
            "We've signed that device out. We recommend changing your password now.",
        ),
    ).toBeVisible();

    await page.goto('/settings/security');
    await expect(page).toHaveURL(/\/login$/);
});

/**
 * The page an emailed link opens holds the link's token in its address, so
 * its document tells the browser to send no Referer with anything it loads;
 * every other page keeps the default.
 */
test('the reset page sends no Referer, other pages only to this site', async ({
    page,
}) => {
    const reset = await page.goto(
        '/reset-password/a-token?email=someone%40keyring.test',
    );
    expect(reset?.headers()['referrer-policy']).toBe('no-referrer');

    const login = await page.goto('/login');
    expect(login?.headers()['referrer-policy']).toBe('same-origin');
});

test('a link whose email change is gone says it no longer works, never what the server looked for', async ({
    page,
}) => {
    await page.goto('/email-changes/999999/confirm/a-token');

    await expect(
        page.getByRole('heading', { name: 'This link no longer works' }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/^Confirm email change/);
    await expect(page.getByText(/No query results|PendingChange/)).toHaveCount(
        0,
    );
    await expect(page.getByText(/Someone asked to change/)).toHaveCount(0);
    await expect(
        page.getByRole('link', { name: 'your account' }),
    ).toHaveAttribute('href', '/dashboard');
});
