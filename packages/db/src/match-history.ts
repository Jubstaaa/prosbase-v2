import { sharedLogger } from '@prosbase/shared/logger'
import {
    and,
    eq,
    gt,
    inArray,
    isNotNull,
    isNull,
    notExists,
    sql,
} from 'drizzle-orm'
import { chunk } from 'es-toolkit'

import type { Database } from './connection.ts'

import { matchInfo } from './schema/matches.ts'
import { deletedSummoners } from './schema/summoners.ts'

export const LINK_CHUNK = 500
export const LINK_LOOKBACK_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

export async function linkEarlierMatches(
    db: Database,
    puuids: string[],
    now = new Date()
): Promise<void> {
    const since = new Date(now.getTime() - LINK_LOOKBACK_DAYS * DAY_MS)

    for (const group of chunk(puuids, LINK_CHUNK)) {
        try {
            await db
                .update(matchInfo)
                .set({ summonerId: sql`${matchInfo.puuid}` })
                .where(
                    and(
                        isNull(matchInfo.summonerId),
                        isNotNull(matchInfo.puuid),
                        gt(matchInfo.gameStartTime, since),
                        inArray(matchInfo.puuid, group),
                        notExists(
                            db
                                .select({ one: sql`1` })
                                .from(deletedSummoners)
                                .where(
                                    eq(deletedSummoners.puuid, matchInfo.puuid)
                                )
                        )
                    )
                )
        } catch (error) {
            sharedLogger('match-history').error(
                { accounts: group.length, err: error },
                'linking earlier games failed'
            )
        }
    }
}
