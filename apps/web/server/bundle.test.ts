import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The image runs a bundle of the server, not the source, built by the Bun the repo pins.
// Bun 1.3.6 bundled Hono's Bun static adapter (hono/bun) into a function that called itself,
// so every static file answered 500 while the source and its tests were fine; 1.4.4 bundles it
// correctly. This builds the same bundle with the Bun running the tests (the pinned one in CI)
// and asks it for real files, so a Bun or Hono upgrade that brings the bug back fails here.
describe('bundled web server', () => {
    let dir: string
    let originalCwd: string
    let app: { request: (input: string) => Response | Promise<Response> }

    beforeAll(async () => {
        dir = await mkdtemp(join(tmpdir(), 'prosbase-web-bundle-'))
        await mkdir(join(dir, 'dist', 'assets'), { recursive: true })
        await writeFile(join(dir, 'dist', 'assets', 'app-abc123.js'), 'console.log(1)')
        await writeFile(join(dir, 'dist', 'robots.txt'), 'User-agent: *')

        const build = await Bun.build({ entrypoints: [join(import.meta.dir, 'app.ts')], target: 'bun', outdir: dir })
        expect(build.success).toBe(true)

        const { createApp } = (await import(join(dir, 'app.js'))) as typeof import('./app.ts')
        app = createApp({ indexHtml: '<html></html>', apiOrigin: 'http://127.0.0.1:1', siteUrl: 'https://prosbase.com' })

        // The static root is relative to the working directory, as it is in the image.
        originalCwd = process.cwd()
        process.chdir(dir)
    })

    afterAll(async () => {
        process.chdir(originalCwd)
        await rm(dir, { recursive: true, force: true })
    })

    test('serves hashed assets with a long cache lifetime', async () => {
        const res = await app.request('http://prosbase.com/assets/app-abc123.js')

        expect(res.status).toBe(200)
        expect(await res.text()).toBe('console.log(1)')
        expect(res.headers.get('Cache-Control')).toContain('immutable')
    })

    test('serves root files such as the one the container healthcheck reads', async () => {
        const res = await app.request('http://prosbase.com/robots.txt')

        expect(res.status).toBe(200)
        expect(await res.text()).toBe('User-agent: *')
    })

    test('answers 404 for a missing asset instead of the page shell', async () => {
        expect((await app.request('http://prosbase.com/assets/missing.js')).status).toBe(404)
    })
})
