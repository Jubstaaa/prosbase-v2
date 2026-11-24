import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

// The image runs a bundle of the server, not the source, built by the Bun the repo pins.
// Bun 1.3.6 bundled Hono's Bun static adapter (hono/bun) into a function that called itself,
// so every static file answered 500 while the source and its tests were fine; 1.4.4 bundles it
// correctly. This builds the same bundle with the Bun running the tests (the pinned one in CI)
// and asks it for real files, so a Bun or Hono upgrade that brings the bug back fails here.
describe('bundled web server', () => {
    let dir: string
    let originalCwd: string
    let app: { request: (input: string) => Response | Promise<Response> }
    let appWithImages: { request: (input: string) => Response | Promise<Response> }

    beforeAll(async () => {
        // Inside the package's node_modules, so the bundle resolves the external sharp from there
        // the way server.js resolves /app/node_modules in the image.
        const cache = join(import.meta.dir, '..', 'node_modules', '.cache')
        await mkdir(cache, { recursive: true })
        dir = await mkdtemp(join(cache, 'prosbase-web-bundle-'))
        await mkdir(join(dir, 'dist', 'assets'), { recursive: true })
        await writeFile(join(dir, 'dist', 'assets', 'app-abc123.js'), 'console.log(1)')
        await writeFile(join(dir, 'dist', 'robots.txt'), 'User-agent: *')

        // External sharp, as the Dockerfile builds it (--external sharp).
        const build = await Bun.build({ entrypoints: [join(import.meta.dir, 'app.ts')], target: 'bun', outdir: dir, external: ['sharp'] })
        expect(build.success).toBe(true)

        const { createApp } = (await import(join(dir, 'app.js'))) as typeof import('./app.ts')
        app = createApp({ indexHtml: '<html></html>', apiOrigin: 'http://127.0.0.1:1', siteUrl: 'https://prosbase.com' })
        const splash = await sharp({ create: { width: 64, height: 36, channels: 3, background: '#336699' } })
            .jpeg()
            .toBuffer()
        appWithImages = createApp({
            indexHtml: '<html></html>',
            apiOrigin: 'http://127.0.0.1:1',
            siteUrl: 'https://prosbase.com',
            imageProxy: {
                fetchImage: () => Promise.resolve(new Response(new Uint8Array(splash), { headers: { 'Content-Type': 'image/jpeg' } })),
            },
        })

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

    // The image loads sharp from node_modules at runtime, as the bundle leaves it external; this
    // is the same import the first splash request makes in production.
    test('transcodes a splash with sharp loaded from outside the bundle', async () => {
        const res = await appWithImages.request('http://prosbase.com/img/splash/Ahri_0.webp')

        expect(res.status).toBe(200)
        expect(res.headers.get('Content-Type')).toBe('image/webp')
        expect((await sharp(new Uint8Array(await res.arrayBuffer())).metadata()).format).toBe('webp')
    })

    test('answers 404 for a missing asset instead of the page shell', async () => {
        expect((await app.request('http://prosbase.com/assets/missing.js')).status).toBe(404)
    })
})
