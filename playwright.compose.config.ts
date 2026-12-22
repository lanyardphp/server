import { defineConfig, devices } from '@playwright/test';

/**
 * compose.yaml's install, which bin/ci/compose-smoke starts and names in
 * COMPOSE_SMOKE_URL, with COMPOSE_FILE and COMPOSE_PROJECT_NAME for the
 * spec's `docker compose exec`. Caddy's local certificate authority signs
 * the site's certificate for localhost, which this browser doesn't trust.
 */
export default defineConfig({
    testDir: 'tests/e2e',
    testMatch: ['compose-*.spec.ts'],
    workers: 1,
    retries: 0,
    timeout: 120_000,
    reporter: 'list',
    use: {
        baseURL: process.env.COMPOSE_SMOKE_URL,
        ignoreHTTPSErrors: true,
        trace: 'retain-on-failure',
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
