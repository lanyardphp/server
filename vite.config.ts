import { defineConfig } from 'vite-plus';

export default defineConfig({
    lint: {
        ignorePatterns: [
            'node_modules/**',
            // The Nuxt app checks its own (web/vite.config.ts). Of the
            // Laravel app, only the emails' build is JavaScript.
            'api/**',
            '!api/maizzle.config.js',
            '!api/resources/',
            '!api/resources/emails/',
            '!api/resources/emails/*.mjs',
            'web/**',
        ],
        options: {
            denyWarnings: true,
            typeAware: true,
        },
    },
    fmt: {
        printWidth: 80,
        tabWidth: 4,
        singleQuote: true,
        semi: true,
        singleAttributePerLine: false,
        htmlWhitespaceSensitivity: 'css',
        ignorePatterns: [
            '.github/**',
            // As for lint, with the emails' templates and api/package.json.
            'api/**',
            '!api/maizzle.config.js',
            '!api/resources/',
            '!api/resources/emails/',
            '!api/resources/emails/**',
            '!api/package.json',
            'web/**',
            // Kept as recorded with the conformance baselines.
            'conformance/**',
            // Prose, in its own hand: tables stay unpadded.
            '**/*.md',
        ],
    },
});
