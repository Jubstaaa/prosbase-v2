import { describe, expect, test } from 'bun:test'
import type { JobsOptions } from 'bullmq'
import { setupSchedulers } from './queues.ts'

// Models the part of BullMQ that matters here: an add whose jobId is still stored, in any
// state, is ignored, and a failed job stays stored unless removeOnFail says otherwise.
function fakeQueue() {
    const stored = new Map<string, JobsOptions>()
    const runs: string[] = []
    return {
        runs,
        upsertJobScheduler: () => Promise.resolve({}),
        add: (name: string, _data: unknown, options: JobsOptions = {}) => {
            const id = options.jobId ?? `${name}-${runs.length}`
            if (stored.has(id)) return Promise.resolve({})
            stored.set(id, options)
            runs.push(id)
            return Promise.resolve({})
        },
        failAll: () => {
            for (const [id, options] of stored) if (options.removeOnFail === true) stored.delete(id)
        },
    }
}

function fakeQueues() {
    return {
        leaderboard: fakeQueue(),
        matchCollection: fakeQueue(),
        ghostDiscovery: fakeQueue(),
        summonerRefresh: fakeQueue(),
        streamStatus: fakeQueue(),
        seasonArchive: fakeQueue(),
    }
}

describe('setupSchedulers', () => {
    test('runs the startup jobs again after a restart that follows a failed run', async () => {
        const queues = fakeQueues()

        await setupSchedulers(queues as never)
        queues.leaderboard.failAll()
        queues.summonerRefresh.failAll()
        await setupSchedulers(queues as never)

        expect(queues.leaderboard.runs).toHaveLength(2)
        expect(queues.summonerRefresh.runs).toHaveLength(2)
    })

    test('does not stack a second startup run on one that is still waiting', async () => {
        const queues = fakeQueues()

        await setupSchedulers(queues as never)
        await setupSchedulers(queues as never)

        expect(queues.leaderboard.runs).toHaveLength(1)
        expect(queues.summonerRefresh.runs).toHaveLength(1)
    })
})
