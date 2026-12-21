import { defineConfig } from 'vite-plus';

// The root's settings (../vite.config.ts), for the Nuxt app.
export default defineConfig({
    lint: {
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
    },
});
