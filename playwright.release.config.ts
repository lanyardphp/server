import { defineConfig, devices } from '@playwright/test';

/**
 * A release on a server of its own, which bin/ci/bare-metal-check installs,
 * upgrades as docs/upgrading.md says and names in RELEASE_UPGRADE_URL.
 */
export default defineConfig({
    testDir: 'tests/e2e',
    testMatch: ['release-*.spec.ts'],
    workers: 1,
    retries: 0,
    reporter: 'list',
    use: {
        baseURL: process.env.RELEASE_UPGRADE_URL,
        trace: 'retain-on-failure',
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
