import { and, eq, gt, inArray, isNotNull, isNull, notExists, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { sharedLogger } from '@prosbase/shared/logger'
import type { Database } from './connection.ts'
import { matchInfo } from './schema/matches.ts'
import { deletedSummoners } from './schema/summoners.ts'

export const LINK_CHUNK = 500
export const LINK_LOOKBACK_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

// summoner_id is only set when a game is processed, so the games an account played before
// it was stored stay NULL, and probuilds and pentakills (which inner-join summoners) never
// show them. There is no index on puuid alone, so the update is shaped to range-scan the
// partial ghost-candidate index (game_start_time, puuid) WHERE summoner_id IS NULL AND puuid
// IS NOT NULL, which bounds it to a recent window. Linking older games needs an index on
// puuid built CONCURRENTLY first.
//
// The accounts are already stored when this runs, so a failure is logged instead of
// failing the caller's write or job.
export async function linkEarlierMatches(db: Database, puuids: string[], now = new Date()) {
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
                                .where(eq(deletedSummoners.puuid, matchInfo.puuid)),
                        ),
                    ),
                )
        } catch (error) {
            sharedLogger('match-history').error({ err: error, accounts: group.length }, 'linking earlier games failed')
        }
    }
}
