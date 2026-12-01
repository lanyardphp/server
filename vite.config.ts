import { defineConfig } from 'vite-plus';

export default defineConfig({
    lint: {
        ignorePatterns: [
            'node_modules/**',
            // The Laravel app checks its own (api/vite.config.ts).
            'api/**',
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
            // Kept as recorded with the conformance baselines.
            'conformance/**',
            // Prose, in its own hand: tables stay unpadded.
            '**/*.md',
        ],
    },
});
