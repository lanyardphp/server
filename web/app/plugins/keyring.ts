import { configureRequests, configureRoutes } from '@entity/keyring';

/**
 * Keyring's helpers as this app uses them: its routes under /api, beside
 * the app's own, and requests that try a 419 again with a new XSRF token.
 */
export default defineNuxtPlugin(() => {
    configureRoutes({ prefix: 'api' });
    configureRequests({ fetch: fetchRenewingCsrf });
});
