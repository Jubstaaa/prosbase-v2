import { node } from '@jubstaa/config/eslint/node'
import { defineConfig } from 'eslint/config'

export default defineConfig([
    ...node({ tsconfigRootDir: import.meta.dirname }),
    {
        files: ['src/scripts/**/*.ts'],
        rules: { 'no-console': 'off' },
    },
])
