import { beforeEach, describe, expect, test } from 'bun:test'
import type { SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { argumentOf, database, whereParams, type RecordedQuery } from '../../test/setup.ts'
import { getGhostPlayers } from './ghosts.service.ts'

const isList = (query: RecordedQuery) => query.path.includes('offset')

let asked: RecordedQuery[]

beforeEach(() => {
    database.reset()
    asked = []
    database.query = (query) => {
        asked.push(query)
        if (isList(query)) return Promise.resolve([])
        return Promise.resolve(query.path.includes('orderBy') ? [] : [{ total: 0 }])
    }
})

describe('getGhostPlayers', () => {
    test('asks for the requested page', async () => {
        await getGhostPlayers({ limit: 25, offset: 50 })

        const list = asked.find(isList)!
        expect(argumentOf(list, 'limit')).toBe(25)
        expect(argumentOf(list, 'offset')).toBe(50)
    })

    // Same matching as the global search: the Riot ID by prefix or similarity, and a bare
    // tag ("KR1") by prefix.
    test('a search matches the Riot ID or the tag by prefix', async () => {
        await getGhostPlayers({ search: 'KR1', limit: 25, offset: 0 })

        expect(whereParams(asked.find(isList)!)).toEqual(['KR1%', 'KR1', 'KR1%'])
    })

    // The tag arm is an alternative to the Riot ID match, not an extra condition on it.
    test('the Riot ID and the tag are alternatives in one condition', async () => {
        await getGhostPlayers({ search: 'KR1', limit: 25, offset: 0 })

        const where = argumentOf(asked.find(isList)!, 'where') as SQL
        expect(new PgDialect().sqlToQuery(where).sql).toMatch(
            /\("summoners"\."game_name" ILIKE .* or "summoners"\."tag_line" ilike \$\d+\)/,
        )
    })

    test('a region filter is upper-cased', async () => {
        await getGhostPlayers({ region: 'euw', limit: 25, offset: 0 })

        expect(whereParams(asked.find(isList)!)).toEqual(['EUW'])
    })
})
