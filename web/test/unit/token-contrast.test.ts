import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

/**
 * The theme's colours meet WCAG 2.2 AA in both themes: text at 4.5:1 on
 * every surface it sits on (1.4.3), field borders and the focus outline at
 * 3:1 against what's around them (1.4.11). Reads the hex tokens that
 * app/assets/css/app.css sets on :root and .dark.
 */

const css = readFileSync(
    new URL('../../app/assets/css/app.css', import.meta.url),
    'utf8',
);

const themes = [':root', '.dark'] as const;
const surfaces = ['paper', 'ground', 'ground-2'] as const;

type Theme = (typeof themes)[number];

function block(theme: Theme): string {
    const escaped = theme.replace('.', '\\.');
    const found = new RegExp(`^${escaped} \\{$(.*?)^\\}$`, 'ms').exec(css);

    if (!found) {
        throw new Error(`app.css has no ${theme} block.`);
    }

    return found[1]!;
}

function token(theme: Theme, name: string): string {
    const value = new RegExp(
        `(?<![\\w-])--${name}:\\s*(#[0-9A-Fa-f]{6});`,
    ).exec(block(theme));

    if (!value) {
        throw new Error(`${theme} sets no hex --${name}.`);
    }

    return value[1]!;
}

function channels(hex: string): number[] {
    return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

function luminance(hex: string): number {
    const [r, g, b] = channels(hex).map((channel) => {
        const value = channel / 255;

        return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);

    return (light! + 0.05) / (dark! + 0.05);
}

type Pair = [
    name: string,
    theme: Theme,
    foreground: string,
    background: string,
    minimum: number,
];

function pairs(): Pair[] {
    return themes.flatMap((theme): Pair[] => [
        ...['ink', 'soft', 'muted-ink', 'link'].flatMap((text) =>
            surfaces.map((surface): Pair => [
                `${theme} ${text} on ${surface}`,
                theme,
                text,
                surface,
                4.5,
            ]),
        ),
        // Only ever on paper: the letters' discs and signed-out names.
        [`${theme} off-ink on paper`, theme, 'off-ink', 'paper', 4.5],
        ...surfaces.map((surface): Pair => [
            `${theme} field-line on ${surface}`,
            theme,
            'field-line',
            surface,
            3,
        ]),
    ]);
}

describe('TokenContrastTest', () => {
    test.each(pairs())(
        'test_each_colour_is_readable_on_what_it_sits_on with data set "%s"',
        (_, theme, foreground, background, minimum) => {
            const ratio = contrast(
                token(theme, foreground),
                token(theme, background),
            );

            expect(
                ratio,
                `--${foreground} on --${background} in ${theme} is ${ratio.toFixed(2)}:1.`,
            ).toBeGreaterThanOrEqual(minimum);
        },
    );

    // An "on" status tag: link-blue text on the wash, which the tag lays
    // over paper (app.config.ts's badge).
    test.each(themes)(
        'test_an_on_tag_keeps_its_text_readable with data set #%#',
        (theme) => {
            const wash =
                /(?<![\w-])--wash:\s*rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\);/.exec(
                    block(theme),
                );

            expect(wash, `${theme} sets no rgba --wash.`).not.toBeNull();

            const alpha = Number(wash![4]);
            const paper = channels(token(theme, 'paper'));
            const blend =
                '#' +
                [wash![1], wash![2], wash![3]]
                    .map((colour, index) =>
                        Math.round(
                            alpha * Number(colour) +
                                (1 - alpha) * paper[index]!,
                        )
                            .toString(16)
                            .padStart(2, '0'),
                    )
                    .join('');

            const ratio = contrast(token(theme, 'link'), blend);

            expect(
                ratio,
                `--link on --wash over --paper in ${theme} is ${ratio.toFixed(2)}:1.`,
            ).toBeGreaterThanOrEqual(4.5);
        },
    );
});

describe('focus and inverted surfaces', () => {
    // The focus outline is a non-text indicator, so 3:1 on every surface.
    test.each(
        themes.flatMap((theme) =>
            surfaces.map((surface) => [theme, surface] as const),
        ),
    )('%s signal on %s reaches 3:1', (theme, surface) => {
        const ratio = contrast(token(theme, 'signal'), token(theme, surface));

        expect(
            ratio,
            `--signal on --${surface} in ${theme} is ${ratio.toFixed(2)}:1.`,
        ).toBeGreaterThanOrEqual(3);
    });

    // The primary button's label: Nuxt UI's inverted text, the ground's
    // colour, on its ink fill.
    test.each(themes)('%s ground on ink reaches 4.5:1', (theme) => {
        const ratio = contrast(token(theme, 'ground'), token(theme, 'ink'));

        expect(
            ratio,
            `--ground on --ink in ${theme} is ${ratio.toFixed(2)}:1.`,
        ).toBeGreaterThanOrEqual(4.5);
    });
});
