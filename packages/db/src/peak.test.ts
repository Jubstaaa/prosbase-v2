import { describe, expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'

delete process.env.DATABASE_URL
const { keepHigherPeak, ladderScore, peakHistory, peakScore, summoners } = await import('./index.ts')

const dialect = new PgDialect()

describe('peakScore', () => {
    const score = dialect.sqlToQuery(peakScore(sql`excluded.rank`, sql`excluded.league_points`))

    test('inlines the expressions it is given and binds no parameters', () => {
        expect(score.params).toEqual([])
        expect(score.sql).toContain("split_part(excluded.rank, ' ', 1)")
        expect(score.sql).toContain('COALESCE(excluded.league_points, 0)')
    })

    test('scores an unranked row as zero', () => {
        expect(score.sql).toStartWith('(CASE WHEN excluded.rank IS NULL THEN 0 ELSE')
    })

    // Master, Grandmaster and Challenger are one LP ladder: same base, no division bonus.
    test('puts the apex tiers on one base and ignores their division', () => {
        expect(score.sql).toContain("WHEN 'CHALLENGER' THEN 80000 WHEN 'GRANDMASTER' THEN 80000 WHEN 'MASTER' THEN 80000")
        expect(score.sql).toContain("IN ('MASTER', 'GRANDMASTER', 'CHALLENGER') THEN 0 ELSE")
    })
})

const squish = (text: string) => text.replace(/\s+/g, ' ').trim()

// Both scores are now generated from RANKS in @prosbase/shared. Stored peak sort keys and the
// leaderboard order depend on the exact values, so the SQL must stay what it was.
describe('scores generated from RANKS', () => {
    test('peakScore renders the same SQL it always has', () => {
        expect(squish(dialect.sqlToQuery(peakScore(sql`r`, sql`lp`)).sql)).toBe(
            squish(`(CASE WHEN r IS NULL THEN 0 ELSE
                CASE split_part(r, ' ', 1)
                    WHEN 'CHALLENGER' THEN 80000 WHEN 'GRANDMASTER' THEN 80000 WHEN 'MASTER' THEN 80000
                    WHEN 'DIAMOND' THEN 70000 WHEN 'EMERALD' THEN 60000 WHEN 'PLATINUM' THEN 50000
                    WHEN 'GOLD' THEN 40000 WHEN 'SILVER' THEN 30000 WHEN 'BRONZE' THEN 20000
                    WHEN 'IRON' THEN 10000 ELSE 0 END
                + CASE WHEN split_part(r, ' ', 1) IN ('MASTER', 'GRANDMASTER', 'CHALLENGER') THEN 0 ELSE
                    CASE split_part(r, ' ', 2) WHEN 'I' THEN 3000 WHEN 'II' THEN 2000 WHEN 'III' THEN 1000 ELSE 0 END END
                + COALESCE(lp, 0) END)::int`),
        )
    })

    test('ladderScore renders the leaderboard score the API used to hand-write', () => {
        const rank = '"summoners"."rank"'
        const query = dialect.sqlToQuery(ladderScore(summoners.rank))
        expect(query.params).toEqual([])
        expect(squish(query.sql)).toBe(
            squish(`CASE
                WHEN ${rank} LIKE 'CHALLENGER%' THEN 30
                WHEN ${rank} LIKE 'GRANDMASTER%' THEN 29
                WHEN ${rank} LIKE 'MASTER%' THEN 28
                WHEN ${rank} LIKE 'DIAMOND I' THEN 27
                WHEN ${rank} LIKE 'DIAMOND II' THEN 26
                WHEN ${rank} LIKE 'DIAMOND III' THEN 25
                WHEN ${rank} LIKE 'DIAMOND IV' THEN 24
                WHEN ${rank} LIKE 'EMERALD I' THEN 23
                WHEN ${rank} LIKE 'EMERALD II' THEN 22
                WHEN ${rank} LIKE 'EMERALD III' THEN 21
                WHEN ${rank} LIKE 'EMERALD IV' THEN 20
                ELSE 0
            END`),
        )
    })
})

describe('keepHigherPeak', () => {
    test('takes the incoming rank only when it scores at least the stored peak', () => {
        const rank = dialect.sqlToQuery(keepHigherPeak.peakedRank).sql
        const [incoming, stored] = rank.split(' >= ')
        expect(incoming).toContain('excluded.rank')
        expect(incoming).not.toContain('"peaked_rank"')
        expect(stored).toContain('"summoners"."peaked_rank"')
        expect(rank).toEndWith('THEN excluded.rank ELSE "summoners"."peaked_rank" END')
    })

    test('moves the LP together with the rank', () => {
        const rank = dialect.sqlToQuery(keepHigherPeak.peakedRank).sql
        const lp = dialect.sqlToQuery(keepHigherPeak.peakedLp).sql
        expect(lp.split(' THEN excluded.league_points')[0]).toBe(rank.split(' THEN excluded.rank')[0]!)
        expect(lp).toEndWith('THEN excluded.league_points ELSE "summoners"."peaked_lp" END')
    })
})

describe('peakHistory', () => {
    // Regression: it was built with the lazy db proxy at module load, so importing
    // @prosbase/db without DATABASE_URL threw.
    test('is built without a database connection', () => {
        const query = dialect.sqlToQuery(sql`SELECT * FROM ${peakHistory}`).sql
        expect(query).toContain(' union all ')
        expect(query).toEndWith('"peak_history"')
    })
})
