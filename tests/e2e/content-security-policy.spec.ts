import { expect, test } from '@playwright/test';

/**
 * The suite runs with the shell's policy enforced (tests/e2e/serve.sh sets
 * CSP_ENFORCE), so every spec sees what a host that enforces it would: a
 * script or style the policy refuses breaks the page instead of being
 * reported.
 */
test('the app enforces its content security policy', async ({ page }) => {
    const response = await page.goto('/login');
    // Beside the frame-ancestors one every page sends.
    expect(await response!.headerValue('content-security-policy')).toContain(
        "script-src 'self'",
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
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'That didn’t work',
    );
    await expect(
        page.locator('meta[http-equiv="Content-Security-Policy"]'),
    ).toHaveCount(0);
    expect(refused).toEqual([]);
});
