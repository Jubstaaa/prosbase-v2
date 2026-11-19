import { describe, expect, test } from 'bun:test'
import { matchInfo } from '@prosbase/db'
import { getTableConfig, PgDialect } from 'drizzle-orm/pg-core'
import { drizzle } from 'drizzle-orm/postgres-js'
import { PARTICIPANT_CONFLICT } from './match-process.ts'

// Postgres only accepts ON CONFLICT (cols) when a unique index on those columns matches it,
// and a partial index only matches when the statement repeats the index predicate as
// written. The in-memory fake in match-process.test.ts cannot see that, so this checks the
// SQL itself. Regression: production rejected every participant insert with "there is no
// unique or exclusion constraint matching the ON CONFLICT specification".
describe('participant insert conflict target', () => {
    const index = getTableConfig(matchInfo).indexes.find((candidate) => candidate.config.name === 'match_info_match_puuid_idx')!
    const dialect = new PgDialect()

    test('the unique index leaves out bot participants, who all share the puuid BOT', () => {
        expect(index.config.unique).toBe(true)
        expect(dialect.sqlToQuery(index.config.where!).sql).toBe(`"summoners_match_info"."puuid" <> 'BOT'`)
    })

    test('the insert names the same columns and repeats the predicate as a literal', () => {
        const { sql, params } = drizzle
            .mock()
            .insert(matchInfo)
            .values({ matchListId: 1, puuid: 'player' })
            .onConflictDoNothing(PARTICIPANT_CONFLICT)
            .toSQL()

        expect(sql).toContain(`on conflict ("summoners_match_list_id","puuid") where "summoners_match_info"."puuid" <> 'BOT' do nothing`)
        expect(params).not.toContain('BOT')
    })

    test('the batched insert of a whole match keeps the predicate and returns the row ids', () => {
        const { sql } = drizzle
            .mock()
            .insert(matchInfo)
            .values([
                { matchListId: 1, puuid: 'player' },
                { matchListId: 1, puuid: 'BOT' },
            ])
            .onConflictDoNothing(PARTICIPANT_CONFLICT)
            .returning({ id: matchInfo.id, puuid: matchInfo.puuid })
            .toSQL()

        expect(sql).toContain(
            `on conflict ("summoners_match_list_id","puuid") where "summoners_match_info"."puuid" <> 'BOT' do nothing returning "id", "puuid"`,
        )
    })
})
