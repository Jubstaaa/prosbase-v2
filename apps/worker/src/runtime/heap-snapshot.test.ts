import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { writeHeapSnapshot } from './heap-snapshot.ts'

describe('writeHeapSnapshot', () => {
    let dir: string | undefined

    afterEach(async () => {
        if (dir) await rm(dir, { force: true, recursive: true })
    })

    test('writes a V8 heap snapshot that DevTools can load into the given directory', async () => {
        dir = await mkdtemp(join(tmpdir(), 'heap-'))

        const path = await writeHeapSnapshot(dir, 'worker')

        expect(await readdir(dir)).toEqual([path.slice(dir.length + 1)])
        expect(path).toMatch(/worker-\d+\.heapsnapshot$/)
        const snapshot = JSON.parse(await readFile(path, 'utf8')) as {
            nodes: number[]
            snapshot: { meta: { node_fields: string[] } }
        }
        expect(snapshot.snapshot.meta.node_fields).toContain('type')
        expect(snapshot.nodes.length).toBeGreaterThan(0)
    })
})
