// The SPA: built by nuxi generate to static files in .output/public, which the
// web server serves beside Laravel's routes (docker/Caddyfile). No Node server
// runs in production.
import { themeScript } from './shared/theme';

const preload = (file: string) =>
    ({
        rel: 'preload',
        href: `/fonts/${file}.woff2`,
        as: 'font',
        type: 'font/woff2',
        crossorigin: '',
    }) as const;

export default defineNuxtConfig({
    compatibilityDate: '2026-12-01',
    ssr: false,
    telemetry: false,
    modules: ['@nuxt/ui', '@nuxt/icon'],
    css: ['~/assets/css/app.css'],
    app: {
        head: {
            htmlAttrs: { lang: 'en' },
            link: [
                { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
                { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
                { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
                preload('geist-latin-400-normal'),
                preload('geist-latin-500-normal'),
                preload('funnel-display-latin-500-normal'),
            ],
            script: [{ innerHTML: themeScript }],
        },
    },
    // Fonts are this app's own files (public/fonts) and the theme is
    // shared/theme.ts's script, so neither module of Nuxt UI's runs. Two colours only:
    // a component can't be asked for a green or an amber.
    ui: {
        fonts: false,
        colorMode: false,
        theme: { colors: ['primary', 'error'] },
    },
    // Icons come from @iconify-json/lucide at build, never from Iconify's
    // API: an icon missing from the bundle renders empty.
    icon: {
        provider: 'none',
        mode: 'svg',
        clientBundle: { scan: { globInclude: ['app/**/*.{vue,ts}'] } },
    },
    typescript: {
        // Type checked with the Node code beside nuxt.config.ts.
        nodeTsConfig: {
            include: [
                '../scripts/**/*',
                '../test/unit/**/*',
                '../vitest.config.ts',
            ],
        },
    },
});
