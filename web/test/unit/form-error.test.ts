import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

/**
 * A form built on Keyring's useForm keeps in its `error` what refused it
 * when no field did and nothing sent the browser on: a 404 for something
 * gone meanwhile, a 429, a 500, no answer at all. A form that doesn't show
 * it says nothing and stays put.
 */

const app = new URL('../../app', import.meta.url).pathname;
const read = (file: string) => readFileSync(join(app, file), 'utf8');

test('every form built on useForm shows its error', () => {
    const silent = readdirSync(app, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.vue'))
        .flatMap((file) =>
            [...read(file).matchAll(/const (\w+) = useForm\(/g)]
                .map(([, form]) => form!)
                .filter(
                    (form) =>
                        !new RegExp(`\\b${form}\\.error\\b`).test(read(file)),
                )
                .map((form) => `${file}: ${form}`),
        );

    expect(silent).toEqual([]);
});
