import { react } from '@jubstaa/config/eslint/react'
import pluginQuery from '@tanstack/eslint-plugin-query'
import { defineConfig } from 'eslint/config'

export default defineConfig([
    ...react({ refresh: 'vite', tsconfigRootDir: import.meta.dirname }),
    pluginQuery.configs['flat/recommended'],
    {
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            group: ['../../**'],
                            message:
                                'Import through the @/ alias instead of climbing two or more folders.',
                        },
                    ],
                },
            ],
        },
    },
])
