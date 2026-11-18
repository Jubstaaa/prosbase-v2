import type { Worker } from 'bullmq'

interface ErrorSource {
    on(event: 'error', listener: (error: Error) => void): unknown
}

export function logConnectionErrors(name: string, client: ErrorSource) {
    client.on('error', (error) => {
        console.error(`[redis:${name}] connection error:`, error.message)
    })
}

export function superviseWorkers(workers: Worker[]) {
    for (const worker of workers) {
        worker.on('error', (err) => {
            console.error(`[${worker.name}] worker error`, err)
        })

        worker.on('failed', (job, err) => {
            console.error(`[${worker.name}] Job ${job?.id} failed`)
            console.error(err?.stack || err?.message || err)
            if ((err as any)?.cause) {
                console.error(`[${worker.name}] Cause:`, (err as any).cause)
            }
        })

        worker.on('completed', (job) => {
            console.log(`[${worker.name}] Job ${job.id} completed`)
        })

        worker.on('active', (job) => {
            console.log(`[${worker.name}] Job ${job.id} active`)
        })
    }
}
