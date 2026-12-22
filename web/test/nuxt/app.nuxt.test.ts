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

    // Every page has a theme switch, the not-found page too: stubbed, this
    // one has none, so only app.vue can follow the system.
    const app = await mountSuspended(App, {
        route: '/nowhere',
        global: { stubs: { ThemeSwitch: true } },
    });
    expect(app.text()).toContain('Page not found');
    expect(app.find('[role=group][aria-label=Theme]').exists()).toBe(false);

    system.matches = true;
    changed();

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    app.unmount();
});
