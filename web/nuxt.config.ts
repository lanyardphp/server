// The SPA: built by nuxi generate to static files in .output/public, which the
// web server serves beside Laravel's routes (docker/Caddyfile). No Node server
// runs in production.
export default defineNuxtConfig({
    compatibilityDate: '2026-12-01',
    ssr: false,
    telemetry: false,
    app: {
        head: {
            htmlAttrs: { lang: 'en' },
        },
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
