import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createLogger } from './logger.ts'

const log = createLogger('heap-snapshot')

export function snapshotHeapOnSignal(name: string, dir = tmpdir()) {
    process.on('SIGUSR2', () => {
        writeHeapSnapshot(dir, name).then(
            path => {
                const rssMb = Math.round(process.memoryUsage().rss / 1048576)
                log.info(
                    { path, rssMb },
                    `Heap snapshot written to ${path} (rss ${rssMb} MB)`
                )
            },
            (error: unknown) => {
                log.error({ err: error }, 'Heap snapshot failed')
            }
        )
    })
}

export async function writeHeapSnapshot(
    dir: string,
    name: string
): Promise<string> {
    const path = join(dir, `${name}-${Date.now()}.heapsnapshot`)
    await Bun.write(path, Bun.generateHeapSnapshot('v8'))
    return path
}
