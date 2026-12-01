import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { writeServerConfigs } from '../../scripts/csp.ts';

const policy =
    "default-src 'self'; " +
    "script-src 'self' 'sha256-9t9kOTpBXQ6UK6UoTUcY2ezm5KT7oB5pbv8ZFsTUBAU=' 'sha256-NLsF158hwB4cVlqsPS6P/wZoHw6fhD93dpSHcZZxMu8=' 'sha256-URrTy+Il/Nz0lHojVUx275hWqAWhkSF0VsHbUM4/6Hw='; " +
    "style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; " +
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

let output: string;

// A build like nuxi generate's: the config script and the import map inline
// in every page, the entry loaded from /_nuxt, a page in a folder of its own,
// and a file that isn't a page.
beforeEach(() => {
    output = mkdtempSync(join(tmpdir(), 'csp-'));
    const page =
        '<!DOCTYPE html><html><head>' +
        '<script type="importmap">{"imports":{}}</script>' +
        '<script type="module" src="/_nuxt/entry.js" crossorigin></script>' +
        '</head><body><div id="__nuxt"></div>' +
        '<script>window.__NUXT__={}</script></body></html>';
    mkdirSync(join(output, 'public/interaction/consent'), { recursive: true });
    writeFileSync(join(output, 'public/200.html'), page);
    writeFileSync(join(output, 'public/index.html'), page);
    writeFileSync(
        join(output, 'public/interaction/consent/index.html'),
        page.replace('</body>', '<script>document.title=1</script></body>'),
    );
    writeFileSync(join(output, 'public/robots.txt'), '<script>no</script>');
});

afterEach(() => rmSync(output, { recursive: true }));

test('Caddy gets every inline script hash from every page, once each, and HSTS outside local', () => {
    writeServerConfigs(join(output, 'public'));

    expect(readFileSync(join(output, 'csp.caddy'), 'utf8')).toBe(
        [
            '# The headers of the SPA documents, written after each build by web/scripts/csp.ts:',
            "# script-src holds the sha256 of every inline script in the build's HTML.",
            'header {',
            `\tContent-Security-Policy "${policy}"`,
            '\tX-Frame-Options "DENY"',
            '\tX-Content-Type-Options "nosniff"',
            '\tReferrer-Policy "same-origin"',
            '}',
            "@hsts expression {env.APP_ENV} != 'local'",
            'header @hsts Strict-Transport-Security "max-age=31536000; includeSubDomains"',
            '',
        ].join('\n'),
    );
});

test('nginx gets the same headers on every response, HSTS included', () => {
    writeServerConfigs(join(output, 'public'));

    expect(readFileSync(join(output, 'csp.nginx.conf'), 'utf8')).toBe(
        [
            '# The headers of the SPA documents, written after each build by web/scripts/csp.ts:',
            "# script-src holds the sha256 of every inline script in the build's HTML.",
            `add_header Content-Security-Policy "${policy}" always;`,
            'add_header X-Frame-Options "DENY" always;',
            'add_header X-Content-Type-Options "nosniff" always;',
            'add_header Referrer-Policy "same-origin" always;',
            'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
            '',
        ].join('\n'),
    );
});
