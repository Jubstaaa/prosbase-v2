import type { Worker } from 'bullmq'

export function superviseWorkers(workers: Worker[]) {
    for (const worker of workers) {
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

    process.on('SIGTERM', async () => {
        console.log('Shutting down workers...')
        await Promise.all(workers.map((w) => w.close()))
        process.exit(0)
    })
}
