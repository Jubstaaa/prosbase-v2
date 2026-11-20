/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    forbidden: [
        {
            name: 'no-circular',
            severity: 'error',
            comment: 'Import cycles make load order matter and keep modules from being understood or tested alone.',
            from: {},
            to: { circular: true },
        },
        {
            name: 'no-orphans',
            severity: 'error',
            comment: 'A module nothing imports and that imports nothing is dead code; delete it or wire it in.',
            from: {
                orphan: true,
                pathNot: [
                    '(^|/)\\.[^/]+\\.(?:js|cjs|mjs|ts|cts|mts|json)$',
                    '\\.d\\.ts$',
                    '(^|/)tsconfig\\.json$',
                    '(^|/)(?:vite|drizzle|eslint)\\.config\\.(?:js|cjs|mjs|ts|cts|mts)$',
                    '\\.test\\.tsx?$',
                    '(^|/)scripts/',
                ],
            },
            to: {},
        },
        {
            name: 'not-to-dev-dep',
            severity: 'error',
            comment: 'Shipped code must only use runtime dependencies; a devDependency is missing from production installs.',
            from: {
                path: '^(apps|packages)/[^/]+/(src|server)/',
                pathNot: ['\\.test\\.tsx?$', '^apps/[^/]+/src/test/'],
            },
            to: {
                dependencyTypes: ['npm-dev'],
                dependencyTypesNot: ['type-only'],
                // Bun ships its own types; @types/* never resolve to runtime code.
                pathNot: ['node_modules/@types/'],
            },
        },
        {
            name: 'no-non-package-json',
            severity: 'error',
            comment:
                'A package missing from the importing workspace package.json only resolves because Bun hoisted it; it breaks when the hoisting changes.',
            from: {},
            to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
        },
        {
            name: 'not-to-unresolvable',
            severity: 'error',
            comment: 'An import that does not resolve is a typo or a dependency missing from package.json.',
            from: {},
            to: { couldNotResolve: true },
        },
    ],
    options: {
        doNotFollow: { path: ['node_modules'] },
        tsPreCompilationDeps: true,
        // The only path alias in the repo (@/* in web); every other workspace resolves the same with or without it.
        tsConfig: { fileName: 'apps/web/tsconfig.json' },
        // Bun's runtime modules, and k6's for scripts/load-test.js, which runs under k6 rather than Bun.
        builtInModules: { add: ['bun', 'bun:test', 'bun:sqlite', 'bun:ffi', 'bun:jsc', 'k6', 'k6/http'] },
        enhancedResolveOptions: {
            exportsFields: ['exports'],
            conditionNames: ['import', 'require', 'node', 'default', 'types'],
            mainFields: ['module', 'main', 'types', 'typings'],
        },
        reporterOptions: {
            text: { highlightFocused: true },
        },
    },
}
