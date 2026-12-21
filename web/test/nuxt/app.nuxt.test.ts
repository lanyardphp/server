import { mountSuspended } from '@nuxt/test-utils/runtime';
import { afterEach, expect, test, vi } from 'vitest';
import { clearNuxtState } from '#imports';
import App from '~/app.vue';

afterEach(() => {
    vi.unstubAllGlobals();
    clearNuxtState('appearance');
    document.documentElement.classList.remove('dark');
});

test('a page without a theme switch still follows the system while the choice is the system’s', async () => {
    let changed = () => {};
    const system = {
        matches: false,
        addEventListener: (_: string, listener: () => void) =>
            (changed = listener),
        removeEventListener: () => {},
    };
    vi.stubGlobal('matchMedia', () => system);

    const app = await mountSuspended(App, { route: '/nowhere' });
    expect(app.text()).toContain('Page not found');

    system.matches = true;
    changed();

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    app.unmount();
});
