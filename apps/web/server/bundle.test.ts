import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

import type * as AppModule from './app.ts'

describe('bundled web server', () => {
    let dir: string
    let originalCwd: string
    let app: { request: (input: string) => Promise<Response> | Response }

    beforeAll(async () => {
        dir = await mkdtemp(join(tmpdir(), 'prosbase-web-bundle-'))
        const client = join(dir, 'build', 'client')
        await mkdir(join(client, 'assets'), { recursive: true })
        await writeFile(
            join(client, 'assets', 'app-abc123.js'),
            'console.log(1)'
        )
        await writeFile(join(client, 'robots.txt'), 'User-agent: *')

        const build = await Bun.build({
            entrypoints: [join(import.meta.dirname, 'app.ts')],
            outdir: dir,
            target: 'bun',
        })
        expect(build.success).toBe(true)

        const { createApp } = (await import(
            join(dir, 'app.js')
        )) as typeof AppModule
        app = createApp({
            apiOrigin: 'http://127.0.0.1:1',
            handleDocument: () =>
                Promise.resolve(new Response('<html></html>')),
            logger: { error: () => undefined },
            siteUrl: 'https://prosbase.com',
        })

        originalCwd = process.cwd()
        process.chdir(dir)
    })

    afterAll(async () => {
        process.chdir(originalCwd)
        await rm(dir, { force: true, recursive: true })
    })

    test('serves hashed assets with a long cache lifetime', async () => {
        const res = await app.request(
            'http://prosbase.com/assets/app-abc123.js'
        )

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
        expect(
            (await app.request('http://prosbase.com/assets/missing.js')).status
        ).toBe(404)
    })
})
