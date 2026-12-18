import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';

/**
 * Keyboard focus shows (WCAG 2.4.7). In Tailwind v4, outline-none and
 * outline-hidden set --tw-outline-style to none, and an outline width such
 * as focus-visible:outline-2 takes its style from that variable, so an
 * element with both shows no outline when focused. Scans the app's code
 * and Nuxt UI's themes as nuxi prepare resolves them (.nuxt/ui).
 */

const web = new URL('../..', import.meta.url).pathname;

function files(folder: string, extensions: string[]): string[] {
    return readdirSync(join(web, folder), { recursive: true, encoding: 'utf8' })
        .filter((file) =>
            extensions.some((extension) => file.endsWith(extension)),
        )
        .map((file) => join(web, folder, file));
}

describe('KeyboardFocusTest', () => {
    test('test_no_class_list_hides_the_outline_it_shows_on_focus', () => {
        const scanned = [
            ...files('app', ['.vue', '.ts']),
            ...files('.nuxt/ui', ['.ts']),
        ];
        const hidden: string[] = [];

        expect(
            scanned.some((file) => file.includes('/.nuxt/ui/')),
            'Run nuxi prepare first: .nuxt/ui holds no themes.',
        ).toBe(true);

        for (const file of scanned) {
            const code = readFileSync(file, 'utf8');

            // ponytail: one string literal at a time, so a pair split across
            // two literals passes; parse the class lists if one turns up.
            for (const literal of code.matchAll(
                /"[^"\n]*"|'[^'\n]*'|`[^`]*`/g,
            )) {
                const classes = literal[0].slice(1, -1).trim().split(/\s+/);

                if (
                    classes.some((name) =>
                        ['outline-none', 'outline-hidden'].includes(name),
                    ) &&
                    classes.some((name) =>
                        /:outline(-\d+|-\[[^\]]+\])?$/.test(name),
                    ) &&
                    !classes.some((name) =>
                        /:outline-(solid|dashed|dotted|double)$/.test(name),
                    )
                ) {
                    const line = code
                        .slice(0, literal.index)
                        .split('\n').length;
                    hidden.push(`${relative(web, file)}:${line}`);
                }
            }
        }

        expect(
            hidden.sort(),
            'outline-none or outline-hidden beside an outline width: drop it (the browser shows no outline without :focus-visible).',
        ).toEqual([]);
    });
});
