import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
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
    const answer = (rows: Array<{ id: string }>) => {
        const asked: RecordedQuery[] = []
        database.query = (query) => {
            asked.push(query)
            return Promise.resolve(rows)
        }
        return asked
    }
    const rendered = (query: RecordedQuery) => new PgDialect().sqlToQuery(argumentOf(query, 'execute') as SQL)

    // Every puuid becomes one bind parameter of the caller's IN (...), and Postgres refuses a
    // statement past 65,535 of them; a one-letter search matches far more accounts than that.
    test('asks for a bounded number of accounts', async () => {
        const asked = answer([{ id: 'puuid-a' }])

        expect(await findSummonerPuuids('a')).toEqual(['puuid-a'])
        expect(rendered(asked[0]!).params.at(-1)).toBe(SUMMONER_SEARCH_LIMIT)
    })

    // A player's exact slug is let through by the filter and ranked first by the global
    // search, so it must rank as an exact hit here too.
    test('ranks an exact player slug like an exact name', async () => {
        const asked = answer([])

        await findSummonerPuuids('ham-1')

        // Once in the filter, once in the score.
        expect(rendered(asked[0]!).sql.split('"players"."slug" = lower(').length - 1).toBeGreaterThanOrEqual(2)
    })

    // The cap must keep the account the search meant: a short name ("caps") matches far more
    // than the cap by similarity, and ordering by puuid cut the exact hit off at random.
    test('keeps the most relevant accounts under the cap, best first, ties by puuid', async () => {
        const asked = answer([])

        await findSummonerPuuids('caps')

        const { sql } = rendered(asked[0]!)
        expect(sql).toContain('union all')
        expect(sql).toContain('similarity(')
        expect(sql).toMatch(/order by max\("score"\) desc, "id" limit \$\d+$/)
    })

    test("scores accounts by their Riot ID and by their player's names", async () => {
        const asked = answer([])

        await findSummonerPuuids('Hide on bush#KR1')

        const { sql, params } = rendered(asked[0]!)
        expect(sql).toContain('"summoners"."game_name"')
        expect(sql).toContain('"players"."roster_name"')
        expect(sql).toContain('"players"."real_name"')
        expect(params).toContain('Hide on bush')
        expect(params).toContain('KR1%')
    })
})
