import { node } from '@jubstaa/config/eslint/node'
import { defineConfig } from 'eslint/config'

export default defineConfig([
    ...node({ tsconfigRootDir: import.meta.dirname }),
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
