import { expect, test } from '@playwright/test';

/**
 * A release upgraded as docs/upgrading.md says, on a server of its own:
 * bin/ci/bare-metal-check switches it to a second build and reloads
 * FrankenPHP, then runs this (playwright.release.config.ts). That build's
 * inline scripts have other hashes, which the reload put in the policy.
 */
test("the start page renders after an upgrade, with nothing refused by the new build's policy", async ({
    page,
}) => {
    const refused: string[] = [];
    await page.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', (event) =>
            console.error(
                `Content Security Policy: ${event.effectiveDirective} refused ${event.blockedURI}`,
            ),
        ),
    );
    page.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) {
            refused.push(message.text());
        }
    });

    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(refused).toEqual([]);
});
