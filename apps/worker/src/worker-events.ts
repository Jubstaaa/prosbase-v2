import type { Worker } from 'bullmq'
import { createLogger } from './logger.ts'

interface ErrorSource {
    on(event: 'error', listener: (error: Error) => void): unknown
}

export function logConnectionErrors(name: string, client: ErrorSource) {
    const log = createLogger('redis')
    client.on('error', (error) => {
        log.error({ err: error, connection: name }, `Connection ${name} error: ${error.message}`)
    })
}

// Logged under the queue's name, the module the job's own lines use too. Per-job lines are
// debug: summoner-refresh alone runs every 10 seconds.
export function superviseWorkers(workers: Worker[]) {
    for (const worker of workers) {
        const log = createLogger(worker.name)

        worker.on('error', (err) => {
            log.error({ err }, 'Worker error')
        })

        worker.on('failed', (job, err) => {
            log.error({ err, jobId: job?.id }, `Job ${job?.id} failed`)
        })

        worker.on('completed', (job) => {
            log.debug({ jobId: job.id }, `Job ${job.id} completed`)
        })

        worker.on('active', (job) => {
            log.debug({ jobId: job.id }, `Job ${job.id} active`)
        })
    }
}
