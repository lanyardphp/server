import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

/**
 * A field's label looks as it does in one place: Field's (UFormField's
 * label, set up in app.config.ts) or, for a field Field doesn't hold,
 * FieldLabel's, which looks the same. No component styles one of its own.
 */

const app = new URL('../../app', import.meta.url).pathname;
const read = (file: string) => readFileSync(join(app, file), 'utf8');

test('no component styles a field’s label of its own', () => {
    const own = readdirSync(app, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.vue'))
        .filter((file) => file !== join('components', 'FieldLabel.vue'))
        .filter((file) => /<label[^>]*\btext-\[13px\]/.test(read(file)));

    expect(own).toEqual([]);
});

test('FieldLabel looks as Field’s label does: its size, line height and colour, in medium weight', () => {
    const formField = read('app.config.ts').match(
        /formField: \{\s*slots: \{\s*label: '([^']+)'/,
    )![1]!;
    const label = read('components/FieldLabel.vue').match(
        /<label[^>]*\bclass="([^"]+)"/,
    )![1]!;

    expect(label.split(' ')).toEqual(
        expect.arrayContaining([...formField.split(' '), 'font-medium']),
    );
});
