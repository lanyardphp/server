// Writes the headers of the SPA's documents beside the build, for the web
// server to send: .output/csp.caddy, which docker/Caddyfile imports, and
// .output/csp.nginx.conf, which the nginx example includes. Run after every
// nuxi generate: script-src allows exactly the inline scripts the build's HTML
// holds (Nuxt's config and import map, new with every build) by their sha256,
// so the server reloads its config after each new build.
//
// Styles keep 'unsafe-inline' for the <style> elements the component library
// adds at runtime (Nuxt UI's colours, Reka UI's scrollbars), which no built
// HTML holds and so have nothing to hash.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const preamble = [
    '# The headers of the SPA documents, written after each build by web/scripts/csp.ts:',
    "# script-src holds the sha256 of every inline script in the build's HTML.",
];

const hsts = 'max-age=31536000; includeSubDomains';

export function writeServerConfigs(publicDir: string): void {
    const headers = documentHeaders(inlineScriptHashes(publicDir));

    writeFileSync(join(dirname(publicDir), 'csp.caddy'), caddyConfig(headers));
    writeFileSync(
        join(dirname(publicDir), 'csp.nginx.conf'),
        nginxConfig(headers),
    );
}

/** Every inline script's hash source, sorted, each once, from every .html file under the folder. */
function inlineScriptHashes(publicDir: string): string[] {
    const hashes = readdirSync(publicDir, { recursive: true, encoding: 'utf8' })
        .filter((path) => path.endsWith('.html'))
        .flatMap((path) =>
            inlineScripts(readFileSync(join(publicDir, path), 'utf8')),
        )
        .map(hashSource);

    return [...new Set(hashes)].sort();
}

function hashSource(script: string): string {
    return `'sha256-${createHash('sha256').update(script).digest('base64')}'`;
}

/** The text of each <script> without a src, whatever its type: the browser hashes it as written. */
function inlineScripts(html: string): string[] {
    return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
        .filter(([, attributes]) => !/(^|\s)src\s*=/i.test(attributes ?? ''))
        .map(([, , text]) => text ?? '');
}

function documentHeaders(scriptHashes: string[]): Record<string, string> {
    const policy = {
        'default-src': "'self'",
        'script-src': ["'self'", ...scriptHashes].join(' '),
        'style-src': "'self' 'unsafe-inline'",
        'font-src': "'self'",
        'img-src': "'self' data:",
        'connect-src': "'self'",
        'object-src': "'none'",
        'base-uri': "'self'",
        'form-action': "'self'",
        'frame-ancestors': "'none'",
    };

    return {
        'Content-Security-Policy': Object.entries(policy)
            .map(([directive, sources]) => `${directive} ${sources}`)
            .join('; '),
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
    };
}

/** HSTS goes out unless APP_ENV is local, read when the request is served. */
function caddyConfig(headers: Record<string, string>): string {
    return [
        ...preamble,
        'header {',
        ...Object.entries(headers).map(
            ([name, value]) => `\t${name} "${value}"`,
        ),
        '}',
        "@hsts expression {env.APP_ENV} != 'local'",
        `header @hsts Strict-Transport-Security "${hsts}"`,
        '',
    ].join('\n');
}

/** nginx serves production only, so HSTS always goes out. */
function nginxConfig(headers: Record<string, string>): string {
    return [
        ...preamble,
        ...Object.entries({
            ...headers,
            'Strict-Transport-Security': hsts,
        }).map(([name, value]) => `add_header ${name} "${value}" always;`),
        '',
    ].join('\n');
}

if (import.meta.main) {
    writeServerConfigs(join(import.meta.dirname, '../.output/public'));
}
