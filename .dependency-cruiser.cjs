/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    forbidden: [
        {
            name: 'no-circular',
            severity: 'error',
            comment:
                'Import cycles make load order matter and keep modules from being understood or tested alone.',
            from: {},
            to: { circular: true },
        },
        {
            name: 'no-orphans',
            severity: 'error',
            comment:
                'A module nothing imports and that imports nothing is dead code; delete it or wire it in.',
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
            comment:
                'Shipped code must only use runtime dependencies; a devDependency is missing from production installs.',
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
            comment:
                'An import that does not resolve is a typo or a dependency missing from package.json.',
            from: {},
            to: { couldNotResolve: true },
        },
        {
            name: 'no-app-to-other-app',
            severity: 'error',
            comment:
                'Apps are deployed separately; code two of them need belongs in packages/. The web exception is the next rule.',
            from: { path: '^apps/([^/]+)/', pathNot: '^apps/web/' },
            to: { path: '^apps/[^/]+/', pathNot: '^apps/$1/' },
        },
        {
            name: 'web-not-to-other-apps',
            severity: 'error',
            comment:
                "The web's typed hono client needs `import type { AppType } from '@prosbase/api'`. Anything else from another app would bundle server code into the browser.",
            from: { path: '^apps/web/' },
            to: {
                path: '^apps/(?!web/)[^/]+/',
                pathNot: '^apps/api/src/index\\.ts$',
            },
        },
        {
            name: 'web-to-api-entry-type-only',
            severity: 'error',
            comment:
                'The API entry may be imported by the web for its types only; a value import would pull the server into the bundle.',
            from: { path: '^apps/web/' },
            to: {
                path: '^apps/api/src/index\\.ts$',
                dependencyTypesNot: ['type-only'],
            },
        },
        {
            name: 'no-package-to-app',
            severity: 'error',
            comment:
                'Packages sit below the apps; importing an app back would tie a shared package to one deployable.',
            from: { path: '^packages/' },
            to: { path: '^apps/' },
        },
        {
            name: 'no-client-to-server-package',
            severity: 'error',
            comment:
                'The web and desktop ship to browsers and users; database clients, Riot API keys and the match store stay on the server.',
            from: { path: '^apps/(web|desktop)/' },
            to: { path: '^packages/(db|riot-api|match-db)/' },
        },
        {
            name: 'web-src-not-to-server',
            severity: 'error',
            comment:
                'apps/web/src is the browser bundle and apps/web/server the Bun process that serves it; the bundle must not import the server.',
            from: { path: '^apps/web/src/' },
            to: { path: '^apps/web/server/' },
        },
        {
            name: 'api-shared-layers-not-to-features',
            severity: 'error',
            comment:
                "lib/ and middleware/ serve every feature; depending on one feature's code would invert the layering.",
            from: { path: '^apps/api/src/(lib|middleware)/' },
            to: { path: '^apps/api/src/features/' },
        },
    ],
    options: {
        doNotFollow: { path: ['node_modules'] },
        tsPreCompilationDeps: true,
        // The only path alias in the repo (@/* in web); every other workspace resolves the same with or without it.
        tsConfig: { fileName: 'apps/web/tsconfig.json' },
        // Bun's runtime modules, and k6's for scripts/load-test.js, which runs under k6 rather than Bun.
        builtInModules: {
            add: [
                'bun',
                'bun:test',
                'bun:sqlite',
                'bun:ffi',
                'bun:jsc',
                'k6',
                'k6/http',
            ],
        },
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
