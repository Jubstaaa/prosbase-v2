import { defineConfig } from 'vitest/config'

export default defineConfig({
    resolve: { tsconfigPaths: true },
    test: { env: { TZ: process.env.TZ ?? 'UTC' } },
})
