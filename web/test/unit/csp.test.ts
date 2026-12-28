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
    "style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; " +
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
            '@emailed_link path /reset-password/* /email/verify/* /email-changes/* /devices/*/report',
            'header @emailed_link >Referrer-Policy "no-referrer"',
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
            'add_header Referrer-Policy $lanyard_referrer_policy always;',
            'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
            '',
        ].join('\n'),
    );
});

// Styles run only by their sha256, never 'unsafe-inline': each <style> a
// page holds, in its head or in the body, where Nuxt writes the loading
// mark's (app/spa-loading-template.html), and each the app adds while it
// runs, which no page holds (Nuxt UI's colours), so the build hands those in.
test('styles are allowed by hash alone, from the pages and from what the app adds while it runs', () => {
    writeFileSync(
        join(output, 'public/index.html'),
        '<!DOCTYPE html><html><head><style>body{margin:0}</style></head><body>' +
            '<div id="__nuxt"></div><div id="__nuxt-loader">' +
            '<style>.lanyard-loading{color:var(--soft)}</style></div>' +
            '</body></html>',
    );

    writeServerConfigs(join(output, 'public'), [
        ':root{--ui-color-primary-500:green}',
        'body{margin:0}',
    ]);

    expect(readFileSync(join(output, 'csp.caddy'), 'utf8')).toContain(
        "; style-src 'self' 'sha256-CDdNBLOAZUb+Dbx9lGWATdmYTb+wCOKs/VyB8IduetY=' 'sha256-IAdwN3biDCQ3brrgp1m8kBEsPQYyqfREKOEfeoREopc=' 'sha256-IwQBBbAkUQvRqxf1jIeE5kk7IYnMz3rXkTajxv57yuI='; font-src",
    );
});

// nginx chooses the documents' Referrer-Policy in its http block, by the
// address the browser asked for: an if in the location would lose its
// try_files, and $uri is 200.html by the time the headers go out.
test('nginx chooses the Referrer-Policy by the address asked for, in its http block', () => {
    writeServerConfigs(join(output, 'public'));

    expect(readFileSync(join(output, 'csp.nginx.http.conf'), 'utf8')).toBe(
        [
            "# The Referrer-Policy of the SPA documents, for nginx's http block, written after",
            '# each build by web/scripts/csp.ts beside csp.nginx.conf, which sends it.',
            'map $request_uri $lanyard_referrer_policy {',
            '\tdefault "same-origin";',
            '\t"~*^/reset-password/" "no-referrer";',
            '\t"~*^/email/verify/" "no-referrer";',
            '\t"~*^/email-changes/" "no-referrer";',
            '\t"~*^/devices/[^/]+/report(\\?|$)" "no-referrer";',
            '}',
            '',
        ].join('\n'),
    );
});

// A URL that holds a token or a signature stays out of the Referer of what
// its page loads: the pages emailed links open, Keyring's, and nothing else.
test('nginx sends no Referer from the pages emailed links open alone', () => {
    writeServerConfigs(join(output, 'public'));
    const policyFor = referrerPolicyMap(
        readFileSync(join(output, 'csp.nginx.http.conf'), 'utf8'),
    );

    for (const path of [
        '/reset-password/a-token',
        '/email/verify/1/a-hash',
        '/email-changes/1/confirm/a-token',
        '/email-changes/1/revert/a-token',
        '/devices/01abc/report',
        '/reset-password/a-token?email=someone%40example.com',
        '/devices/01abc/report?signature=a-signature',
        '/Reset-Password/a-token',
    ]) {
        expect(policyFor(path), path).toBe('no-referrer');
    }

    for (const path of [
        '/login',
        '/email/verify',
        '/reset-password',
        '/devices/01abc/report/more',
        '/settings/reset-password/a-token',
        '/login?next=/reset-password/a-token',
    ]) {
        expect(policyFor(path), path).toBe('same-origin');
    }
});

/**
 * The map's answer for a request URI, as nginx gives it: the value of the
 * first regex that matches (~* ignores case), or the default.
 */
function referrerPolicyMap(config: string): (requestUri: string) => string {
    const entries = [...config.matchAll(/^\t"~\*(.+)" "(.+)";$/gm)].map(
        ([, pattern, value]) => ({ pattern: new RegExp(pattern!, 'i'), value }),
    );
    const fallback = /^\tdefault "(.+)";$/m.exec(config)![1]!;

    return (requestUri) =>
        entries.find(({ pattern }) => pattern.test(requestUri))?.value ??
        fallback;
}

// Valet's driver (LocalValetDriver.php) sends the documents' headers from
// PHP, so it reads them as data: the same headers, no HSTS (Valet is local
// development), and the emailed links' pattern for their Referrer-Policy.
test('Valet gets the same headers as JSON, with the emailed links’ pattern', () => {
    writeServerConfigs(join(output, 'public'));
    const valet = JSON.parse(
        readFileSync(join(output, 'csp.json'), 'utf8'),
    ) as { headers: Record<string, string>; emailedLink: string };

    expect(valet.headers).toEqual({
        'Content-Security-Policy': policy,
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
    });
    expect('/reset-password/a-token').toMatch(new RegExp(valet.emailedLink));
    expect('/login').not.toMatch(new RegExp(valet.emailedLink));
});
