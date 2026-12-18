import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

/**
 * Reduced motion lives in one rule, app.css's, which stills every
 * transition, animation and press for every page; no component opts in or
 * out on its own.
 */

const app = new URL('../../app', import.meta.url).pathname;
const css = readFileSync(join(app, 'assets/css/app.css'), 'utf8');

test('app.css holds the one reduced-motion rule, and it stills everything', () => {
    const rules = [
        ...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{/g),
    ];

    expect(rules).toHaveLength(1);

    const rule = css.slice(rules[0]!.index);

    expect(rule).toMatch(/animation-duration: 0\.01ms !important;/);
    expect(rule).toMatch(/transition-duration: 0\.01ms !important;/);
    expect(rule).toMatch(/:active \{\s*scale: none !important;/);
});

test('no component carries reduced motion of its own', () => {
    const own = readdirSync(app, { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.(vue|ts)$/.test(file))
        .filter((file) =>
            /motion-(reduce|safe):|prefers-reduced-motion/.test(
                readFileSync(join(app, file), 'utf8'),
            ),
        );

    expect(own).toEqual([]);
});
