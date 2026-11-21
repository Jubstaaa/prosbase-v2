import { describe, expect, test } from 'bun:test'
import { summoners } from '@prosbase/db'
import { PgDialect } from 'drizzle-orm/pg-core'
import { argumentOf, database, type RecordedQuery } from '../test/setup.ts'
import {
    findSummonerPuuids,
    leagueFilter,
    parseRiotId,
    playerFilter,
    summonerFilter,
    SUMMONER_SEARCH_LIMIT,
    teamFilter,
} from './search-filters.ts'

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

    // List filters find what the global search finds: a prefix match, which keeps short
    // names ("iu", "ham") findable, or trigram similarity for misspellings ("fkaer").
    test.each(['iu', 'ham', 'fkaer'])('%p matches names by prefix or similarity, like the global search', (term) => {
        const { sql, params } = render(term)

        expect(sql).toContain('"players"."roster_name" ILIKE $')
        expect(sql).toContain('"players"."roster_name" % $')
        expect(sql).toContain('"players"."real_name" % $')
        expect(params).toContain(`${term}%`)
        expect(params).toContain(term)
    })

    test('a slug like "ham-1" is matched exactly', () => {
        const { sql, params } = render('ham-1')

        expect(sql).toContain('"players"."slug" = lower($1)')
        expect(params[0]).toBe('ham-1')
    })

    test('a Riot ID matches the name part on players and accounts', () => {
        const { sql, params } = render('Hide on bush#KR1')

        expect(params).toContain('Hide on bush%')
        expect(sql).toContain('"summoners"."game_name" % $')
        expect(params).toContain('KR1%')
    })
})

describe('summonerFilter', () => {
    const render = (term: string) => new PgDialect().sqlToQuery(summonerFilter(term))

    test('matches the game name by prefix or similarity and the tag by prefix', () => {
        const { sql, params } = render('Chovy#KR2')

        expect(sql).toContain('"summoners"."game_name" ILIKE $')
        expect(sql).toContain('"summoners"."game_name" % $')
        expect(sql).toContain('"summoners"."tag_line" ILIKE $')
        expect(params).toEqual(['Chovy%', 'Chovy', 'KR2%'])
    })
})

describe.each([
    ['teamFilter', teamFilter, 'teams'],
    ['leagueFilter', leagueFilter, 'leagues'],
] as const)('%s', (_name, filter, table) => {
    test('matches the slug exactly and both names by prefix or similarity', () => {
        const { sql, params } = new PgDialect().sqlToQuery(filter(' lck '))

        expect(sql).toContain(`"${table}"."slug" = lower($1)`)
        expect(sql).toContain(`"${table}"."name" % $`)
        expect(sql).toContain(`"${table}"."short_name" % $`)
        expect(params).toContain('lck%')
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
