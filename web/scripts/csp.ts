// Writes the headers of the SPA's documents beside the build, for the web
// server to send: .output/csp.caddy, which docker/Caddyfile imports,
// .output/csp.nginx.conf, which the nginx example includes, and
// .output/csp.json, which Valet's driver reads (LocalValetDriver.php). Run after every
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

/**
 * The pages emailed links open (Keyring's EMAILED_LINKS routes, at their
 * paths without /api): the URL holds a token or a signature, so their
 * documents send no Referer with what they load.
 */
const emailedLinks = [
    '/reset-password/*',
    '/email/verify/*',
    '/email-changes/*',
    '/devices/*/report',
];

export function writeServerConfigs(publicDir: string): void {
    const headers = documentHeaders(inlineScriptHashes(publicDir));

    writeFileSync(join(dirname(publicDir), 'csp.caddy'), caddyConfig(headers));
    writeFileSync(
        join(dirname(publicDir), 'csp.nginx.conf'),
        nginxConfig(headers),
    );
    writeFileSync(join(dirname(publicDir), 'csp.json'), valetConfig(headers));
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

/**
 * HSTS goes out unless APP_ENV is local, read when the request is served.
 * The emailed-link pages' Referrer-Policy is deferred (>), so it replaces
 * the one above however Caddy orders the two.
 */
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
        `@emailed_link path ${emailedLinks.join(' ')}`,
        'header @emailed_link >Referrer-Policy "no-referrer"',
        '',
    ].join('\n');
}

/**
 * nginx serves production only, so HSTS always goes out. The include sits
 * in a server or location block, where set and if may go.
 */
function nginxConfig(headers: Record<string, string>): string {
    const emailedLink = emailedLinks.map(nginxPattern).join('|');

    return [
        ...preamble,
        `set $lanyard_referrer_policy "${headers['Referrer-Policy']}";`,
        `if ($uri ~ "${emailedLink}") {`,
        '\tset $lanyard_referrer_policy "no-referrer";',
        '}',
        ...Object.entries({
            ...headers,
            'Referrer-Policy': '$lanyard_referrer_policy',
            'Strict-Transport-Security': hsts,
        }).map(([name, value]) =>
            value.startsWith('$')
                ? `add_header ${name} ${value} always;`
                : `add_header ${name} "${value}" always;`,
        ),
        '',
    ].join('\n');
}

/**
 * Valet serves local development only, so no HSTS, as Caddy with APP_ENV
 * local. The emailed-link pages' pattern is a PCRE, as nginx's is.
 */
function valetConfig(headers: Record<string, string>): string {
    return JSON.stringify(
        { headers, emailedLink: emailedLinks.map(nginxPattern).join('|') },
        null,
        4,
    );
}

/**
 * A Caddy path pattern as an nginx regex: a * at the end is any rest, one
 * in the middle a single path segment, as Caddy matches them.
 */
function nginxPattern(path: string): string {
    return path.endsWith('*')
        ? `^${path.slice(0, -1)}`
        : `^${path.replaceAll('*', '[^/]+')}$`;
}

if (import.meta.main) {
    writeServerConfigs(join(import.meta.dirname, '../.output/public'));
}
