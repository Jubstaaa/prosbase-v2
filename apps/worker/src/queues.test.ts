import type { JobsOptions } from 'bullmq'

import { describe, expect, test } from 'bun:test'

import { setupSchedulers } from './queues.ts'

function fakeQueue() {
    const stored = new Map<string, JobsOptions>()
    const runs: string[] = []
    return {
        add: (name: string, _data: unknown, options: JobsOptions = {}) => {
            const id = options.jobId ?? `${name}-${runs.length}`
            if (stored.has(id)) return Promise.resolve({})
            stored.set(id, options)
            runs.push(id)
            return Promise.resolve({})
        },
        failAll: () => {
            for (const [id, options] of stored)
                if (options.removeOnFail === true) stored.delete(id)
        },
        runs,
        upsertJobScheduler: () => Promise.resolve({}),
    }
}

function fakeQueues() {
    return {
        ghostDiscovery: fakeQueue(),
        leaderboard: fakeQueue(),
        matchCollection: fakeQueue(),
        seasonArchive: fakeQueue(),
        streamStatus: fakeQueue(),
        summonerRefresh: fakeQueue(),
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
