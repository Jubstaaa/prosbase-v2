import { beforeEach, describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'
import { database, whereIncludes, type RecordedQuery } from '../../test/setup.ts'
import { checkPlayerLiveGameBySlug } from '../live-game/live-game.service.ts'
import { getPlayers } from './list.service.ts'
import { getPlayerOverviewBySlug } from './overview.service.ts'
import { getPlayerPentakillsBySlug, playerHasPentakills } from './pentakills.service.ts'
import { findPlayerMetaBySlug, getPlayerBySlug } from './profile.service.ts'
import { getPlayerRecords } from './records.service.ts'
import { getPlayerStatsBySlug } from './stats.service.ts'
import { visiblePlayerCondition } from './visibility.ts'

describe('visiblePlayerCondition', () => {
    // Deceased players keep their row for history but get no public page.
    test('hides players with a date of death', () => {
        expect(new PgDialect().sqlToQuery(visiblePlayerCondition()).sql).toBe('"players"."deathdate" is null')
    })
})

// Every public lookup by slug resolves the player with its first query, so that query is the
// one that must keep deceased players out. Nothing is found here, so each stops after it.
describe('public player lookups hide deceased players', () => {
    let asked: RecordedQuery[]

    beforeEach(() => {
        database.reset()
        asked = []
        database.query = (query) => {
            asked.push(query)
            return Promise.resolve(query.path.at(-1) === 'findFirst' ? undefined : [])
        }
    })

    test.each([
        ['profile', () => getPlayerBySlug('faker')],
        ['overview', () => getPlayerOverviewBySlug('faker')],
        ['records', () => getPlayerRecords('faker')],
        ['stats', () => getPlayerStatsBySlug('faker')],
        ['pentakill videos', () => getPlayerPentakillsBySlug('faker')],
        ['page meta', () => findPlayerMetaBySlug('faker')],
        ['pentakill check for page meta', () => playerHasPentakills('faker')],
        ['live game', () => checkPlayerLiveGameBySlug('faker')],
        ['pros list', () => getPlayers({ women: false, limit: 20 })],
    ])('%s', async (_name, lookup) => {
        await lookup().catch(() => undefined)

        expect(asked.length).toBeGreaterThan(0)
        expect(whereIncludes(asked[0]!, visiblePlayerCondition())).toBe(true)
    })
})
