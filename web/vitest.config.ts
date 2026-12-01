import { defineVitestProject } from '@nuxt/test-utils/config';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        projects: [
            {
                test: {
                    name: 'unit',
                    environment: 'node',
                    include: ['test/unit/*.test.ts'],
                },
            },
            // Boots Nuxt once, when the config loads.
            await defineVitestProject({
                test: {
                    name: 'nuxt',
                    environment: 'nuxt',
                    environmentOptions: {
                        nuxt: { domEnvironment: 'happy-dom' },
                    },
                    include: ['test/nuxt/*.nuxt.test.ts'],
                },
            }),
        ],
    },
});
