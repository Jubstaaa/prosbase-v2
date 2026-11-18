import { describe, expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'

delete process.env.DATABASE_URL
const { keepHigherPeak, peakHistory, peakScore } = await import('./index.ts')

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
