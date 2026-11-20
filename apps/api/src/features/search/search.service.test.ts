import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { clearChampionCache } from '../../lib/champions.ts'
import { database, queriedTable, whereIncludes, type RecordedQuery } from '../../test/setup.ts'
import { visiblePlayerCondition } from '../players/visibility.ts'
import { search } from './search.service.ts'

const realFetch = globalThis.fetch
let asked: RecordedQuery[]

beforeEach(() => {
    database.reset()
    clearChampionCache()
    asked = []
    database.query = async (query) => {
        asked.push(query)
        return []
    }
    // Champions come from Data Dragon; failing it leaves the database results.
    globalThis.fetch = (async () => {
        throw new Error('offline')
    }) as unknown as typeof fetch
})
afterEach(() => {
    globalThis.fetch = realFetch
})

describe('search', () => {
    // Deceased players keep their row for history but are never offered as a result.
    test('finds players only among visible ones', async () => {
        await search('faker')

        const playerSearch = asked.find((query) => queriedTable(query) === 'players')
        expect(playerSearch).toBeDefined()
        expect(whereIncludes(playerSearch!, visiblePlayerCondition())).toBe(true)
    })
})
