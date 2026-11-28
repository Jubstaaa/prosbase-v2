import { react } from '@jubstaa/config/eslint/react'
import pluginQuery from '@tanstack/eslint-plugin-query'
import { defineConfig } from 'eslint/config'

export default defineConfig([
    ...react({ refresh: 'vite', tsconfigRootDir: import.meta.dirname }),
    pluginQuery.configs['flat/recommended'],
])
