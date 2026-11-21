// @ts-check
import js from '@eslint/js'
import pluginQuery from '@tanstack/eslint-plugin-query'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import prettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import { reactRefresh } from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const REACT_FILES = ['apps/web/src/**/*.{ts,tsx}', 'apps/desktop/src/**/*.{ts,tsx}']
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
        extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
        languageOptions: {
            parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
        },
        linterOptions: { reportUnusedDisableDirectives: 'error' },
        rules: {
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/no-unused-vars': [
                'error',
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
        files: REACT_FILES,
        extends: [
            reactHooks.configs.flat.recommended,
            reactRefresh.configs.vite(),
            jsxA11y.flatConfigs.recommended,
            pluginQuery.configs['flat/recommended'],
        ],
        languageOptions: { globals: globals.browser },
        rules: {
            // React ignores a handler's return value, so `onClick={async () => …}` is idiomatic here.
            '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
            // Kit fields opening inside a dialog or popover take focus on purpose; the kit manages it.
            'jsx-a11y/no-autofocus': ['error', { ignoreNonDOM: true }],
        },
    },
    {
        files: ['**/*.test.{ts,tsx}'],
        rules: {
            // bun-types declares the `.rejects`/`.resolves` matchers as returning void, but they return
            // promises that must be awaited; every hit of this rule in tests is that false positive.
            '@typescript-eslint/await-thenable': 'off',
        },
    },
    {
        files: ['scripts/**/*.mjs', 'apps/desktop/scripts/**/*.mjs', '**/*.config.{ts,mjs,js}'],
        languageOptions: { globals: globals.node },
    },
    {
        // k6 script: runs in the k6 runtime, not Node or Bun, and k6 ships no types to check it with.
        files: ['scripts/load-test.js'],
        extends: [tseslint.configs.disableTypeChecked],
        languageOptions: { globals: { __ENV: 'readonly', __VU: 'readonly', __ITER: 'readonly' } },
    },
    prettier,
])
