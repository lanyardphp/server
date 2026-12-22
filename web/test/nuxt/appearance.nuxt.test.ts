import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { h } from 'vue';
import { clearNuxtState } from '#imports';
import { ThemeSwitch } from '#components';
import { appearanceFrom } from '~/composables/useAppearance';
import { themeScript } from '#shared/theme';
import { mountInApp } from './in-app';

const forged = [
    "dark';alert(1)//",
    '</script><script>alert(1)</script>',
    'Dark',
];

function setCookie(value: string | null) {
    document.cookie =
        value === null
            ? 'appearance=; path=/; max-age=0'
            : `appearance=${value}; path=/`;
}

beforeEach(() => {
    setCookie(null);
    clearNuxtState('appearance');
    document.documentElement.classList.remove('dark');
});

afterEach(() => {
    vi.unstubAllGlobals();
});

/**
 * What the theme script does with each cookie, run as the page runs it: as
 * text, in the page's global scope, under a system that prefers light or
 * dark.
 */
function themeFor(system: 'light' | 'dark') {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === `(prefers-color-scheme: ${system})`,
    }));

    return ['light', 'dark', 'system', ...forged].map((value) => {
        setCookie(value);
        // oxlint-disable-next-line no-eval
        globalThis.eval(themeScript);

        return [value, document.documentElement.classList.contains('dark')];
    });
}

test('the theme script goes dark only for the dark choice, or for the system while it is dark', () => {
    expect(themeFor('light')).toEqual([
        ['light', false],
        ['dark', true],
        ['system', false],
        ...forged.map((value) => [value, false]),
    ]);
    expect(themeFor('dark')).toEqual([
        ['light', false],
        ['dark', true],
        ['system', true],
        ...forged.map((value) => [value, true]),
    ]);
    expect(document.documentElement.outerHTML).not.toContain('alert(1)');
});

test('the appearance cookie counts only as one of its three values', () => {
    const cookies = ['light', 'dark', 'system', ...forged].map(
        (value) => `theme=x; appearance=${value}`,
    );

    expect(cookies.map(appearanceFrom)).toEqual([
        'light',
        'dark',
        'system',
        'system',
        'system',
        'system',
    ]);
    expect(appearanceFrom('')).toBe('system');
});

test('the theme switch is a named group of three buttons, each saying whether it is pressed', async () => {
    const page = await mountInApp(() => h(ThemeSwitch));
    const pressed = () =>
        page
            .findAll('button')
            .map((button) => [
                button.attributes('aria-label'),
                button.attributes('aria-pressed'),
            ]);

    expect(page.get('[role="group"]').attributes('aria-label')).toBe('Theme');
    expect(pressed()).toEqual([
        ['Light', 'false'],
        ['Dark', 'false'],
        ['Follow system', 'true'],
    ]);

    await page.get('button[aria-label="Dark"]').trigger('click');

    expect(pressed()).toEqual([
        ['Light', 'false'],
        ['Dark', 'true'],
        ['Follow system', 'false'],
    ]);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(appearanceFrom(document.cookie)).toBe('dark');

    page.unmount();
});
