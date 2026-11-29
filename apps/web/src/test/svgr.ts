import { transform } from '@svgr/core'
import jsx from '@svgr/plugin-jsx'
import { plugin } from 'bun'
import { readFile } from 'node:fs/promises'

plugin({
    name: 'svgr',
    setup(build) {
        build.onResolve({ filter: /\.svg\?react$/ }, ({ importer, path }) => ({
            namespace: 'svgr',
            path: Bun.resolveSync(
                path.replace(/\?react$/, ''),
                importer ? importer.replace(/[^/]*$/, '') : process.cwd()
            ),
        }))
        build.onLoad(
            { filter: /\.svg$/, namespace: 'svgr' },
            async ({ path }) => ({
                contents: await transform(
                    await readFile(path, 'utf8'),
                    { jsxRuntime: 'automatic', plugins: [jsx] },
                    { componentName: 'Svg' }
                ),
                loader: 'jsx',
            })
        )
    },
})
