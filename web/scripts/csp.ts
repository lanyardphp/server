// Writes the headers of the SPA's documents beside the build, for the web
// server to send: .output/csp.caddy, which docker/Caddyfile imports,
// .output/csp.nginx.conf, which the nginx example includes, and
// .output/csp.json, which Valet's driver reads (LocalValetDriver.php). Run after every
// nuxi generate: script-src allows exactly the inline scripts the build's HTML
// holds (Nuxt's config and import map, new with every build) by their sha256,
// so the server reloads its config after each new build.
//
// style-src does the same for styles, with no 'unsafe-inline': every <style>
// the build's HTML holds, and the one Nuxt UI's colours plugin adds in the
// browser, which no page holds, so it's made here (nuxt-ui-colors.ts).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { nuxtUiColorsStyle } from './nuxt-ui-colors.ts';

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

/**
 * runtimeStyles are the texts of the <style> elements the app adds while it
 * runs, which no built page holds.
 */
export function writeServerConfigs(
    publicDir: string,
    runtimeStyles: string[] = [],
): void {
    const pages = builtPages(publicDir);
    const headers = documentHeaders(
        hashSources(pages.flatMap((page) => inlineTexts(page, 'script'))),
        hashSources([
            ...pages.flatMap((page) => inlineTexts(page, 'style')),
            ...runtimeStyles,
        ]),
    );

    writeFileSync(join(dirname(publicDir), 'csp.caddy'), caddyConfig(headers));
    writeFileSync(
        join(dirname(publicDir), 'csp.nginx.conf'),
        nginxConfig(headers),
    );
    writeFileSync(join(dirname(publicDir), 'csp.json'), valetConfig(headers));
}

/** The HTML of every .html file under the folder. */
function builtPages(publicDir: string): string[] {
    return readdirSync(publicDir, { recursive: true, encoding: 'utf8' })
        .filter((path) => path.endsWith('.html'))
        .map((path) => readFileSync(join(publicDir, path), 'utf8'));
}

/** Each text's hash source, sorted, each once. */
function hashSources(texts: string[]): string[] {
    const hashes = texts.map(
        (text) =>
            `'sha256-${createHash('sha256').update(text).digest('base64')}'`,
    );

    return [...new Set(hashes)].sort();
}

/**
 * The text of each <script> without a src, whatever its type, or of each
 * <style>: the browser hashes it as written.
 */
function inlineTexts(html: string, tag: 'script' | 'style'): string[] {
    const element = new RegExp(
        `<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}\\s*>`,
        'gi',
    );

    return [...html.matchAll(element)]
        .filter(([, attributes]) => !/(^|\s)src\s*=/i.test(attributes ?? ''))
        .map(([, , text]) => text ?? '');
}

function documentHeaders(
    scriptHashes: string[],
    styleHashes: string[],
): Record<string, string> {
    const policy = {
        'default-src': "'self'",
        'script-src': ["'self'", ...scriptHashes].join(' '),
        'style-src': ["'self'", ...styleHashes].join(' '),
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
    const web = join(import.meta.dirname, '..');

    writeServerConfigs(join(web, '.output/public'), [
        await nuxtUiColorsStyle(web),
    ]);
}
