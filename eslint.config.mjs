// @ts-check
import js from '@eslint/js'
import prettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import { reactRefresh } from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const REACT_FILES = ['apps/web/src/**/*.{ts,tsx}', 'apps/desktop/src/**/*.{ts,tsx}']

// Only files that belong to a workspace tsconfig can be linted with type information.
const TYPED_FILES = [
    'apps/*/src/**/*.{ts,tsx}',
    'packages/*/src/**/*.{ts,tsx}',
    'apps/web/server/**/*.ts',
    'apps/web/scripts/**/*.ts',
    'packages/db/scripts/**/*.ts',
    'packages/db/drizzle.config.ts',
]

export default defineConfig([
    globalIgnores([
        '**/dist/**',
        '**/node_modules/**',
        '**/target/**',
        '**/.turbo/**',
        '**/coverage/**',
        '.claude/**',
        '.full-review/**',
        '.full-stack-feature/**',
        '.security-hardening/**',
        '.superpowers/**',
        '.playwright-mcp/**',
        'apps/desktop/src-tauri/**',
        'apps/web/public/**',
        'packages/db/drizzle/**',
    ]),
    {
        files: ['**/*.{ts,tsx,js,mjs,cjs}'],
        extends: [js.configs.recommended, tseslint.configs.recommended],
        linterOptions: { reportUnusedDisableDirectives: 'warn' },
        rules: {
            // Pervasive in the existing code: reported as typing debt to burn down, not a gate.
            '@typescript-eslint/no-explicit-any': 'warn',
            '@typescript-eslint/no-unused-vars': [
                'warn',
                {
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_',
                    caughtErrorsIgnorePattern: '^_',
                    destructuredArrayIgnorePattern: '^_',
                    ignoreRestSiblings: true,
                },
            ],
        },
    },
    {
        files: TYPED_FILES,
        languageOptions: {
            parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
        },
        rules: {
            '@typescript-eslint/no-floating-promises': 'error',
            '@typescript-eslint/no-misused-promises': 'error',
        },
    },
    {
        files: REACT_FILES,
        extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
        languageOptions: { globals: globals.browser },
        rules: {
            // React ignores a handler's return value, so `onClick={async () => …}` is idiomatic here.
            '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
            // Only affects Fast Refresh granularity in dev, never production behaviour.
            'react-refresh/only-export-components': 'warn',
        },
    },
    {
        files: ['scripts/**/*.mjs', '**/*.config.{ts,mjs,js}'],
        languageOptions: { globals: globals.node },
    },
    {
        // k6 script: runs in the k6 runtime, not Node or Bun.
        files: ['scripts/load-test.js'],
        languageOptions: { globals: { __ENV: 'readonly', __VU: 'readonly', __ITER: 'readonly' } },
    },
    prettier,
])
