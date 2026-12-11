import svgr from 'vite-plugin-svgr'
import { defineConfig } from 'vitest/config'

export default defineConfig({
    plugins: [svgr()],
    resolve: { tsconfigPaths: true },
    test: {
        env: { TZ: process.env.TZ ?? 'UTC' },
        projects: [
            {
                extends: true,
                test: {
                    include: ['src/**/*.test.{ts,tsx}'],
                    name: 'dom',
                    setupFiles: ['./src/test/dom.ts'],
                    testTimeout: 15_000,
                },
            },
            {
                extends: true,
                test: {
                    include: ['server/**/*.test.ts', 'scripts/**/*.test.ts'],
                    name: 'server',
                },
            },
        ],
    },
})
