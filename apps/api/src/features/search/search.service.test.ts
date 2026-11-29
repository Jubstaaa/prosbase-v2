import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { clearChampionCache } from '../../domain/champions.ts'
import {
    database,
    queriedTable,
    type RecordedQuery,
    whereIncludes,
} from '../../test/setup.ts'
import { visiblePlayerCondition } from '../players/visibility.ts'
import { search } from './search.service.ts'

const realFetch = globalThis.fetch
let asked: RecordedQuery[]

beforeEach(() => {
    database.reset()
    clearChampionCache()
    asked = []
    database.query = query => {
        asked.push(query)
        return Promise.resolve([])
    }

    globalThis.fetch = (() =>
        Promise.reject(new Error('offline'))) as unknown as typeof fetch
})
afterEach(() => {
    globalThis.fetch = realFetch
})

describe('search', () => {
    test('finds players only among visible ones', async () => {
        await search('faker')

        const playerSearch = asked.find(
            query => queriedTable(query) === 'players'
        )
        expect(playerSearch).toBeDefined()
        expect(whereIncludes(playerSearch!, visiblePlayerCondition())).toBe(
            true
        )
    })
})
