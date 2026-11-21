import { describe, expect, test } from 'bun:test'
import { summoners } from '@prosbase/db'
import { PgDialect } from 'drizzle-orm/pg-core'
import { argumentOf, database, type RecordedQuery } from '../test/setup.ts'
import { findSummonerPuuids, parseRiotId, playerFilter, SUMMONER_SEARCH_LIMIT } from './search-filters.ts'

describe('parseRiotId', () => {
    test('plain name has no tag', () => {
        expect(parseRiotId('Faker')).toEqual({ name: 'Faker', tagLine: null })
    })

    test('splits a full Riot ID', () => {
        expect(parseRiotId('Hide on bush#KR1')).toEqual({ name: 'Hide on bush', tagLine: 'KR1' })
    })

    test('trims around the separator', () => {
        expect(parseRiotId('Chovy #KR2')).toEqual({ name: 'Chovy', tagLine: 'KR2' })
    })

    test('a trailing hash is not a tag', () => {
        expect(parseRiotId('Caps#')).toEqual({ name: 'Caps', tagLine: null })
    })

    // Falling back to the raw query keeps a leading-hash search matchable instead of
    // searching for an empty name, which would return the whole table's prefix matches.
    test('leading hash falls back to the raw query', () => {
        expect(parseRiotId('#KR1')).toEqual({ name: '#KR1', tagLine: 'KR1' })
    })

    test('only the first hash separates name from tag', () => {
        expect(parseRiotId('a#b#c')).toEqual({ name: 'a', tagLine: 'b#c' })
    })
})

// A SQL builder: the condition it builds is its behaviour. The list services that use it are
// tested on the search terms they ask for.
describe('playerFilter', () => {
    const render = (term: string) => new PgDialect().sqlToQuery(playerFilter(term))

    // Players complained that short names ("ham", "iu") found nothing. They must reach the
    // database as substring matches on the names, with no minimum length and no trigram
    // cut-off, which drops short strings.
    test.each(['iu', 'ham', 'IU'])('a short search %p matches names as a substring', (term) => {
        const { sql, params } = render(term)

        expect(sql).toContain('"players"."roster_name" ilike $')
        expect(sql).toContain('"players"."real_name" ilike $')
        expect(sql).not.toContain(' % ')
        expect(params).toContain(`%${term}%`)
    })

    test('a slug like "ham-1" is matched exactly', () => {
        const { sql, params } = render('ham-1')

        expect(sql).toContain('"players"."slug" = lower($1)')
        expect(params[0]).toBe('ham-1')
    })

    test('a Riot ID matches the name part on players', () => {
        expect(render('Hide on bush#KR1').params).toContain('%Hide on bush%')
    })
})

describe('findSummonerPuuids', () => {
    // Every puuid becomes one bind parameter of the caller's IN (...), and Postgres refuses a
    // statement past 65,535 of them; a one-letter search matches far more accounts than that.
    test('asks for a bounded number of accounts', async () => {
        const asked: RecordedQuery[] = []
        database.query = (query) => {
            asked.push(query)
            return Promise.resolve([{ id: 'puuid-a' }])
        }

        expect(await findSummonerPuuids('a')).toEqual(['puuid-a'])
        expect(asked.map((query) => argumentOf(query, 'limit'))).toEqual([SUMMONER_SEARCH_LIMIT])
    })

    // Without an order the cap keeps whichever accounts Postgres reaches first, so the same
    // search could filter a different set of pentakills from one request to the next.
    test('caps a stable, puuid-ordered set of accounts', async () => {
        const asked: RecordedQuery[] = []
        database.query = (query) => {
            asked.push(query)
            return Promise.resolve([])
        }

        await findSummonerPuuids('a')
        expect(asked).toHaveLength(1)
        expect(argumentOf(asked[0]!, 'orderBy')).toBe(summoners.id)
    })
})
