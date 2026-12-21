/**
 * The Laravel app, from the repo root where Playwright runs: artisan, its
 * log and .env.e2e are there.
 */
export const appPath = 'api';

export const port = 8137;
export const baseURL = `http://localhost:${port}`;

/**
 * "php" (FrankenPHP on docker/Caddyfile) or "octane" (Laravel in Octane's
 * FrankenPHP workers, docker/Caddyfile.worker).
 */
export const server = process.env.E2E_SERVER === 'octane' ? 'octane' : 'php';

/**
 * Everything else lives in .env.e2e, which serve.sh writes: Laravel loads it
 * instead of .env when APP_ENV is "e2e", under either server. (Octane clears
 * variables named in the env file, so plain overrides wouldn't survive.)
 */
export const env = { APP_ENV: 'e2e' };
