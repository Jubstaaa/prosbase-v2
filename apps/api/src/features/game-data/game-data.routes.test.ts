import { beforeEach, describe, expect, test } from 'bun:test'

import { app } from '../../index.ts'
import { answerByTable, cacheRedis, database } from '../../test/setup.ts'

beforeEach(() => {
    cacheRedis.entries.clear()
    database.reset()
})

describe('GET /api/countries', () => {
    test('is cached under a key no list-shaped answer was ever stored under', async () => {
        answerByTable({ player_nationalities: () => [{ code: 'kr' }] })

        const res = await app.request('/api/countries')

        expect(await res.json()).toMatchObject({
            data: [{ code: 'kr', name: 'South Korea' }],
        })
        expect([...cacheRedis.entries.keys()]).toEqual([
            'game-data:v2:/api/countries:',
        ])
    })
})
