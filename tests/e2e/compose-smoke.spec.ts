import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { currentTotp } from './helpers';

/**
 * compose.yaml's install as someone running it meets it: bin/ci/compose-smoke
 * starts it and runs this spec against it (playwright.compose.config.ts).
 * Its admin works in the shell through `docker compose exec`.
 */

/** A docker compose command's output, or what it said when it failed. */
function compose(...args: string[]): string {
    try {
        return execFileSync('docker', ['compose', ...args], {
            encoding: 'utf8',
        });
    } catch (error) {
        const { stdout, stderr } = error as { stdout: string; stderr: string };
        throw new Error(
            `docker compose ${args.join(' ')}:\n${stdout}${stderr}`,
        );
    }
}

/** A block of commands in docs/install-docker.md, by its name. */
function guideBlock(name: string): string {
    return execFileSync(
        'bin/ci/guide-block',
        ['docs/install-docker.md', name],
        {
            encoding: 'utf8',
        },
    );
}

/** A block of docs/install-docker.md, run as written: its output. */
function runGuide(name: string): string {
    try {
        return execFileSync(
            'bash',
            ['-euo', 'pipefail', '-c', guideBlock(name)],
            {
                encoding: 'utf8',
            },
        );
    } catch (error) {
        const { stdout, stderr } = error as { stdout: string; stderr: string };
        throw new Error(`install-docker.md's ${name}:\n${stdout}${stderr}`);
    }
}

function artisan(...args: string[]): string {
    return compose('exec', '-T', 'app', 'php', 'api/artisan', ...args);
}

/** The headers the build wrote for the Nuxt app's documents. */
function documentHeaders(): Record<string, string> {
    return JSON.parse(
        compose('exec', '-T', 'app', 'cat', 'web/.output/csp.json'),
    ).headers;
}

/** The links to check an address with in the mail the log mailer wrote. */
function addressCheckLinks(baseURL: string): string[] {
    const pattern = new RegExp(
        `${baseURL}/api/email/verify/\\d+/\\w+\\?expires=\\d+&(?:amp;)?signature=\\w+`,
        'g',
    );

    return Array.from(
        compose('logs', '--no-color', 'app', 'worker').matchAll(pattern),
        ([link]) => link.replaceAll('&amp;', '&'),
    );
}

/**
 * The link to check an address with, from the mail the log mailer wrote to
 * the containers' output, leaving out the links of mail sent before. Mail may
 * be sent after the response, or by the worker, so this waits for it.
 */
async function addressCheckLink(
    baseURL: string,
    sentBefore: string[] = [],
): Promise<string> {
    let link = '';

    await expect(() => {
        link =
            addressCheckLinks(baseURL).find(
                (sent) => !sentBefore.includes(sent),
            ) ?? '';
        expect(link).not.toBe('');
    }).toPass();

    return link;
}

async function signIn(
    page: Page,
    email: string,
    password: string,
): Promise<void> {
    await page.getByLabel('Work email').fill(email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/**
 * The second factor every account is asked for first, from the security
 * page it was sent to, then on to the dashboard its sign in was going to.
 */
async function addAuthenticatorApp(
    page: Page,
    password: string,
): Promise<void> {
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Authenticator app' }).click();
    const confirm = page.getByRole('dialog', { name: 'Enter your password' });
    await confirm.getByLabel('Password').fill(password);
    await confirm.getByRole('button', { name: 'Continue' }).click();

    const dialog = page.getByRole('dialog');
    const secret = (await dialog.locator('code').textContent())?.trim() ?? '';
    await dialog
        .getByLabel('Code', { exact: true })
        .fill(await currentTotp(secret));
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect(
        page.getByRole('heading', { name: 'Save your recovery codes' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'I’ve saved these' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
}

test("the Nuxt app's documents carry the build's headers, on the paths only development gives Laravel too", async ({
    request,
}) => {
    const headers = documentHeaders();

    for (const path of ['/', '/login', '/no/such/page', '/emails', '/try/x']) {
        const response = await request.get(path);

        expect(response.status(), path).toBe(200);
        expect(await response.text(), path).toContain('<div id="__nuxt"');
        for (const [name, value] of Object.entries(headers)) {
            expect(
                response.headers()[name.toLowerCase()],
                `${path}: ${name}`,
            ).toBe(value);
        }
        expect(response.headers()['strict-transport-security'], path).toBe(
            'max-age=31536000; includeSubDomains',
        );
    }
});

test('discovery names the site as its issuer', async ({ request, baseURL }) => {
    const discovery = await request.get('/.well-known/openid-configuration');

    expect(discovery.status()).toBe(200);
    expect((await discovery.json()).issuer).toBe(baseURL);
});

test("a guest's session has nobody in it, and its cookie is __Host- and Secure", async ({
    request,
}) => {
    const session = await request.get('/api/session');

    expect(session.status()).toBe(200);
    expect((await session.json()).user).toBeNull();
    const cookie = session
        .headersArray()
        .find(
            ({ name, value }) =>
                name.toLowerCase() === 'set-cookie' &&
                value.includes('-session='),
        );
    expect(cookie?.value).toMatch(/^__Host-[^=]+-session=/);
    expect(cookie?.value).toMatch(/;\s*secure(;|$)/i);
});

test('an error shows nothing of how it happened', async ({ request }) => {
    const json = await request.get('/api/nope', {
        headers: { Accept: 'application/json' },
    });

    expect(json.status()).toBe(404);
    expect(Object.keys(await json.json())).toEqual(['message']);

    const html = await request.get('/api/nope', {
        headers: { Accept: 'text/html' },
    });

    expect(html.status()).toBe(404);
    const page = await html.text();
    expect(page).not.toContain('NotFoundHttpException');
    expect(page).not.toContain('vendor/laravel');
});

test('an invited admin makes an account, checks the address, signs in and is granted a role', async ({
    page,
    baseURL,
}) => {
    const email = `admin-${randomUUID()}@example.com`;
    const password = randomUUID();

    const invitation = artisan('invite', email).match(/^https:\S+/m)?.[0];
    expect(invitation).toBeDefined();

    await page.goto(invitation!);
    await page.getByLabel('Name').fill('First Admin');
    await page.getByLabel('Work email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByText(
            "Thanks for registering. We've emailed that address with what to do next.",
        ),
    ).toBeVisible();

    await page.goto(await addressCheckLink(baseURL!));
    await expect(
        page.getByText('Sign in to finish verifying your email address.'),
    ).toBeVisible();
    await signIn(page, email, password);

    // In, and like everyone else asked for a second factor first.
    await expect(page).toHaveURL(/\/settings\/security$/);
    await expect(
        page.getByText('Add a second factor to carry on'),
    ).toBeVisible();
    const session = await page.request.get('/api/session');
    expect((await session.json()).user).toMatchObject({
        email,
        emailVerified: true,
    });

    // Someone may hold an admin role once they can sign in.
    expect(artisan('lanyard:admin', 'grant', email, 'owner')).toContain(
        `"${email}" may now take owner over everything.`,
    );
});

test("the first admin, made with install-docker.md's commands as written", async ({
    page,
    baseURL,
}) => {
    const email = /invite (\S+)/.exec(guideBlock('admin-invite'))?.[1];
    expect(email).toBeDefined();
    const password = randomUUID();
    const sentBefore = addressCheckLinks(baseURL!);

    const invitation = runGuide('admin-invite').match(/^https:\S+/m)?.[0];
    expect(invitation).toBeDefined();

    await page.goto(invitation!);
    await page.getByLabel('Name').fill('First Admin');
    await page.getByLabel('Work email').fill(email!);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByText(
            "Thanks for registering. We've emailed that address with what to do next.",
        ),
    ).toBeVisible();

    await page.goto(await addressCheckLink(baseURL!, sentBefore));
    await signIn(page, email!, password);
    await expect(
        page.getByText('Add a second factor to carry on'),
    ).toBeVisible();
    await addAuthenticatorApp(page, password);

    const role = runGuide('admin-role');
    expect(role).toContain(`"${email}" may now take owner over everything.`);

    // Then, as the guide says, /admin and the activation page.
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/activate$/);
    const activation = page.getByRole('form', { name: 'Activate a role' });
    await expect(
        activation
            .getByLabel('Role', { exact: true })
            .locator('option:checked'),
    ).toHaveText('Owner');
    await activation
        .getByLabel('Reason', { exact: true })
        .fill('First sign in to the console');
    await activation.getByRole('button', { name: 'Activate' }).click();
    await expect(page.getByText(/^Owner · until \d\d:\d\d$/)).toBeVisible();
});

/**
 * An app's sign in, as the app makes it: authorization code with PKCE, then
 * the code redeemed with the app's secret. bin/ci/compose-smoke then restores
 * a backup that holds these tokens, as docs/operations.md says, and checks
 * that none of them is live afterwards.
 */
test('an app signs someone in and is given an access token and a refresh token', async ({
    page,
    request,
    baseURL,
}) => {
    const app = {
        id: randomUUID(),
        secret: randomBytes(32).toString('hex'),
        redirectUri: 'https://app.example.test/callback',
    };
    artisan(
        'lanyard:client',
        'Smoke app',
        `--id=${app.id}`,
        `--secret=${app.secret}`,
        `--redirect-uri=${app.redirectUri}`,
        '--access=everyone',
        '--refresh-tokens',
        '--no-interaction',
    );

    const email = `person-${randomUUID()}@example.com`;
    const password = randomUUID();
    const sentBefore = addressCheckLinks(baseURL!);
    const invitation = artisan('invite', email).match(/^https:\S+/m)?.[0];
    expect(invitation).toBeDefined();
    await page.goto(invitation!);
    await page.getByLabel('Name').fill('Someone');
    await page.getByLabel('Work email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByText(
            "Thanks for registering. We've emailed that address with what to do next.",
        ),
    ).toBeVisible();
    await page.goto(await addressCheckLink(baseURL!, sentBefore));
    await signIn(page, email, password);
    await expect(
        page.getByText('Add a second factor to carry on'),
    ).toBeVisible();
    await addAuthenticatorApp(page, password);

    const discovery = await (
        await request.get('/.well-known/openid-configuration')
    ).json();
    const verifier = randomBytes(32).toString('base64url');
    // In the browser's session; the redirect is read, not followed.
    const authorized = await page.request.get(
        `${discovery.authorization_endpoint}?${new URLSearchParams({
            response_type: 'code',
            client_id: app.id,
            redirect_uri: app.redirectUri,
            scope: 'openid',
            state: 'smoke-state',
            code_challenge: createHash('sha256')
                .update(verifier)
                .digest('base64url'),
            code_challenge_method: 'S256',
        })}`,
        { maxRedirects: 0 },
    );
    expect(authorized.status()).toBe(302);
    const callback = new URL(authorized.headers().location);
    expect(`${callback.origin}${callback.pathname}`).toBe(app.redirectUri);
    expect(callback.searchParams.get('state')).toBe('smoke-state');

    const tokens = await request.post(discovery.token_endpoint, {
        form: {
            grant_type: 'authorization_code',
            code: callback.searchParams.get('code')!,
            redirect_uri: app.redirectUri,
            client_id: app.id,
            client_secret: app.secret,
            code_verifier: verifier,
        },
    });
    expect(tokens.status()).toBe(200);
    expect(await tokens.json()).toMatchObject({
        access_token: expect.any(String),
        refresh_token: expect.any(String),
    });
});
