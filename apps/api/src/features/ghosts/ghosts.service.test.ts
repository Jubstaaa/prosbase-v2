import type { SQL } from 'drizzle-orm'

import { beforeEach, describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import {
    argumentOf,
    database,
    type RecordedQuery,
    whereParams,
} from '../../test/setup.ts'
import { getGhostPlayers } from './ghosts.service.ts'

const isList = (query: RecordedQuery) => query.path.includes('offset')

let asked: RecordedQuery[]

beforeEach(() => {
    database.reset()
    asked = []
    database.query = query => {
        asked.push(query)
        if (isList(query)) return Promise.resolve([])
        return Promise.resolve(
            query.path.includes('orderBy') ? [] : [{ total: 0 }]
        )
    }
})

describe('getGhostPlayers', () => {
    test('asks for the requested page', async () => {
        await getGhostPlayers({ limit: 25, offset: 50 })

        const list = asked.find(isList)!
        expect(argumentOf(list, 'limit')).toBe(25)
        expect(argumentOf(list, 'offset')).toBe(50)
    })

    test('a search matches the Riot ID or the tag by prefix', async () => {
        await getGhostPlayers({ limit: 25, offset: 0, search: 'KR1' })

        expect(whereParams(asked.find(isList)!)).toEqual([
            'KR1%',
            'KR1',
            'KR1%',
        ])
    })

    test('the Riot ID and the tag are alternatives in one condition', async () => {
        await getGhostPlayers({ limit: 25, offset: 0, search: 'KR1' })

        const where = argumentOf(asked.find(isList)!, 'where') as SQL
        expect(new PgDialect().sqlToQuery(where).sql).toMatch(
            /\("summoners"\."game_name" ILIKE .* or "summoners"\."tag_line" ilike \$\d+\)/
        )
    })

    test('a region filter is upper-cased', async () => {
        await getGhostPlayers({ limit: 25, offset: 0, region: 'euw' })

        expect(whereParams(asked.find(isList)!)).toEqual(['EUW'])
    })
})
