import { react } from '@jubstaa/config/eslint/react'
import pluginQuery from '@tanstack/eslint-plugin-query'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
    globalIgnores(['.react-router', 'build']),
    ...react({
        generated: ['src/components/ui/**'],
        refresh: 'vite',
        tsconfigRootDir: import.meta.dirname,
    }),
    {
        files: ['src/root.tsx', 'src/routes/**/*.tsx'],
        rules: {
            'react-refresh/only-export-components': [
                'error',
                {
                    allowConstantExport: true,
                    allowExportNames: [
                        'clientLoader',
                        'handle',
                        'headers',
                        'links',
                        'loader',
                        'shouldRevalidate',
                    ],
                },
            ],
        },
    },
    pluginQuery.configs['flat/recommended'],
    {
        rules: {
            'perfectionist/sort-objects': [
                'error',
                {
                    customGroups: [
                        {
                            elementNamePattern: '^queryFn$',
                            groupName: 'query-fn',
                        },
                        {
                            elementNamePattern: '^initialPageParam$',
                            groupName: 'initial-page-param',
                        },
                        {
                            elementNamePattern: '^getNextPageParam$',
                            groupName: 'next-page-param',
                        },
                    ],
                    groups: [
                        'query-fn',
                        'initial-page-param',
                        'next-page-param',
                        'unknown',
                    ],
                    type: 'natural',
                },
            ],
        },
    },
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
