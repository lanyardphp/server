export type Appearance = 'light' | 'dark' | 'system';

const year = 60 * 60 * 24 * 365;

/**
 * The appearance cookie's choice: light or dark, and anything else (unset
 * included) the system's.
 */
export function appearanceFrom(cookie: string): Appearance {
    const value = /(?:^|; )appearance=([^;]*)/.exec(cookie)?.[1];

    return value === 'light' || value === 'dark' ? value : 'system';
}

/**
 * Light, dark or the system's setting, kept in the appearance cookie, which
 * shared/theme.ts's head script reads before first paint and the server's
 * remaining pages read too. While the choice is the system's, the page
 * follows the system as it changes.
 */
export function useAppearance() {
    const appearance = useState<Appearance>('appearance', () =>
        appearanceFrom(document.cookie),
    );
    const system = matchMedia('(prefers-color-scheme: dark)');

    const apply = () =>
        document.documentElement.classList.toggle(
            'dark',
            appearance.value === 'dark' ||
                (appearance.value === 'system' && system.matches),
        );

    onMounted(() => system.addEventListener('change', apply));
    onBeforeUnmount(() => system.removeEventListener('change', apply));

    function update(value: Appearance) {
        appearance.value = value;
        document.cookie = `appearance=${value};path=/;max-age=${year};SameSite=Lax`;
        apply();
    }

    return { appearance: readonly(appearance), update };
}
