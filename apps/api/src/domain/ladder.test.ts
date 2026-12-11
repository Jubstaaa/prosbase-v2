import { players } from '@prosbase/db'
import { beforeEach, describe, expect, test } from 'bun:test'
import { isNotNull, isNull, type SQL } from 'drizzle-orm'
import { PgDialect, QueryBuilder } from 'drizzle-orm/pg-core'

import {
    answerByTable,
    database,
    ladderStatement,
    whereParams,
} from '@/test/setup.ts'

import { ladderPlacements, ladderWhere, rankedLadder } from './ladder.ts'

const dialect = new PgDialect()
const render = (condition: SQL | undefined) =>
    condition ? dialect.sqlToQuery(condition).sql : ''

function rankedStatement(where: SQL | undefined) {
    const { best, ranked } = rankedLadder(where)
    return new QueryBuilder().with(best, ranked).select().from(ranked).toSQL()
}

beforeEach(() => {
    database.reset()
})

describe('rankedLadder', () => {
    test('keeps each player once, with their best account', () => {
        expect(rankedStatement(undefined).sql).toContain(
            'select distinct on ("summoners"."player_id")'
        )
    })

    test('ranks by tier, then LP with no LP as 0, then player id, so pages never overlap', () => {
        expect(rankedStatement(undefined).sql).toContain(
            'row_number() over (order by "rank_score" desc, coalesce("best"."league_points", 0) desc, "player_id") as "placement"'
        )
    })

    test('counts the whole filtered ladder for the total', () => {
        expect(rankedStatement(undefined).sql).toContain(
            'count(*) over () as "total"'
        )
    })

    test('ranks only the players the filters keep', () => {
        const { params, sql } = rankedStatement(
            ladderWhere({ regionCodes: ['KR'] })
        )
        expect(sql).toContain('"summoners"."region" in ($2)')
        expect(params).toContain('KR')
    })

    test('links no team that is disbanded', () => {
        const { params, sql } = rankedStatement(undefined)
        expect(sql).toContain(
            'left join "teams" on ("players"."team_id" = "teams"."id" and "teams"."is_disbanded" = $1)'
        )
        expect(params[0]).toBe(false)
    })
})

describe('ladderWhere', () => {
    test.each([
        [false, isNull(players.teamId)],
        [true, isNotNull(players.teamId)],
    ])('hasTeam=%p keeps only the matching players', (hasTeam, condition) => {
        expect(render(ladderWhere({ hasTeam }))).toContain(render(condition))
    })

    test('always leaves out accounts of no player and players who died', () => {
        const where = render(ladderWhere({}))
        expect(where).toContain('"summoners"."player_id" is not null')
        expect(where).toContain('"players"."deathdate" is null')
    })
})

describe('ladderPlacements', () => {
    test('are the placements of the player overall, by role and among players of their country', async () => {
        const placed = { country: 3, overall: 9, role: 4, roleCountry: 1 }
        const asked = answerByTable({ placements: () => [placed] })

        expect(
            await ladderPlacements(ladderWhere({ regionCodes: ['KR'] }), {
                countryCode: 'TR',
                id: 42,
            })
        ).toEqual(placed)
        expect(whereParams(asked[0]!)).toEqual([42])
        expect(ladderStatement(asked[0]!).params).toContain('KR')
    })

    test('are null for a player off that ladder', async () => {
        answerByTable({ placements: () => [] })

        expect(
            await ladderPlacements(ladderWhere({}), {
                countryCode: null,
                id: 42,
            })
        ).toBeNull()
    })
})
