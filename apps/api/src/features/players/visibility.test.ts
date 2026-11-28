import { beforeEach, describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import {
    database,
    type RecordedQuery,
    whereIncludes,
} from '../../test/setup.ts'
import { checkPlayerLiveGameBySlug } from '../live-game/live-game.service.ts'
import { getPlayers } from './list.service.ts'
import { getPlayerOverviewBySlug } from './overview.service.ts'
import {
    getPlayerPentakillsBySlug,
    playerHasPentakills,
} from './pentakills.service.ts'
import { findPlayerMetaBySlug, getPlayerBySlug } from './profile.service.ts'
import { getPlayerRecords } from './records.service.ts'
import { getPlayerStatsBySlug } from './stats.service.ts'
import { visiblePlayerCondition } from './visibility.ts'

describe('visiblePlayerCondition', () => {
    test('hides players with a date of death', () => {
        expect(new PgDialect().sqlToQuery(visiblePlayerCondition()).sql).toBe(
            '"players"."deathdate" is null'
        )
    })
})

describe('public player lookups hide deceased players', () => {
    let asked: RecordedQuery[]

    beforeEach(() => {
        database.reset()
        asked = []
        database.query = query => {
            asked.push(query)
            return Promise.resolve(
                query.path.at(-1) === 'findFirst' ? undefined : []
            )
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
        ['pros list', () => getPlayers({ limit: 20, women: false })],
    ])('%s', async (_name, lookup) => {
        await lookup().catch(() => undefined)

        expect(asked.length).toBeGreaterThan(0)
        expect(whereIncludes(asked[0]!, visiblePlayerCondition())).toBe(true)
    })
})
