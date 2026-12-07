import type { IConfiguration } from 'dependency-cruiser'

type BuiltInModules = NonNullable<
    NonNullable<IConfiguration['options']>['builtInModules']
>

const config: IConfiguration = {
    extends: '@jubstaa/config/dependency-cruiser',
    forbidden: [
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
            name: 'not-to-unresolvable',
            severity: 'error',
            comment:
                'React Router generates route types under .react-router/types (joined through rootDirs) and the server build as a virtual module, so neither is a file on disk.',
            from: {},
            to: {
                couldNotResolve: true,
                pathNot: ['(^|/)\\+types/', '^virtual:react-router/'],
            },
        },
        {
            name: 'not-to-dev-dep',
            severity: 'error',
            comment:
                'Shipped code must only use runtime dependencies; a devDependency is missing from production installs.',
            from: {
                path: '^(apps|packages)/[^/]+/(src|server)/',
                pathNot: [
                    '\\.test\\.tsx?$',
                    '^apps/[^/]+/src/test/',
                    '^apps/web/src/routes\\.ts$',
                ],
            },
            to: {
                dependencyTypes: ['npm-dev'],
                dependencyTypesNot: ['type-only'],
                pathNot: ['node_modules/@types/'],
            },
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
        tsConfig: {
            fileName: process.env.DEPCRUISE_TS_CONFIG ?? 'tsconfig.json',
        },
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
        } as BuiltInModules,
        reporterOptions: {
            text: { highlightFocused: true },
        },
    },
}

export default config
