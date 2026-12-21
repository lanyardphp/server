import { defineConfig } from 'vite-plus';

export default defineConfig({
    lint: {
        ignorePatterns: [
            'node_modules/**',
            // The Laravel app and the Nuxt app check their own
            // (api/vite.config.ts, web/vite.config.ts).
            'api/**',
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
            'api/**',
            'web/**',
            // Kept as recorded with the conformance baselines.
            'conformance/**',
            // Prose, in its own hand: tables stay unpadded.
            '**/*.md',
        ],
    },
});
