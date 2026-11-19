import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLogger } from './logger.ts'

const log = createLogger('heap-snapshot')

// The workers' memory grows steadily in production and a profiler cannot be attached to a
// running container, so `docker compose kill -s SIGUSR2 <service>` asks the process for a
// snapshot instead. Two of them taken some time apart, compared in Chrome DevTools, show
// what is piling up. Writing one pauses the process for a few seconds.
export async function writeHeapSnapshot(dir: string, name: string): Promise<string> {
    const path = join(dir, `${name}-${Date.now()}.heapsnapshot`)
    await Bun.write(path, Bun.generateHeapSnapshot('v8'))
    return path
}

export function snapshotHeapOnSignal(name: string, dir = tmpdir()) {
    process.on('SIGUSR2', () => {
        writeHeapSnapshot(dir, name).then(
            (path) => {
                const rssMb = Math.round(process.memoryUsage().rss / 1048576)
                log.info({ path, rssMb }, `Heap snapshot written to ${path} (rss ${rssMb} MB)`)
            },
            (error) => log.error({ err: error }, 'Heap snapshot failed'),
        )
    })
}
