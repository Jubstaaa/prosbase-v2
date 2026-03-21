import { Worker } from 'bullmq'
import { db, matchList, matchInfo } from '@prosbase/db'
import { getTimelineCollection } from '@prosbase/match-db'
import { eq, and } from 'drizzle-orm'
import { getMatchTimeline } from '@prosbase/riot-api'
import type { Region } from '@prosbase/types'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!

function extractRegion(matchId: string): Region {
    const prefix = matchId.split('_')[0]!.toLowerCase()
    const map: Record<string, Region> = {
        euw1: 'euw1', eun1: 'eun1', na1: 'na1', kr: 'kr',
        br1: 'br1', la1: 'la1', la2: 'la2', jp1: 'jp1',
        oc1: 'oc1', tr1: 'tr1', ru: 'ru', ph2: 'ph2',
        sg2: 'sg2', th2: 'th2', tw2: 'tw2', vn2: 'vn2',
    }
    return map[prefix] ?? 'euw1'
}

export const matchTimelineWorker = new Worker(
    'match-timeline',
    async () => {
        console.log('[MatchTimeline] Starting fetch cycle')

        const matches = await db
            .select({
                id: matchList.id,
                matchId: matchList.matchId,
                gameVersion: matchList.gameVersion,
            })
            .from(matchList)
            .where(
                and(
                    eq(matchList.isFetchedMatchInfo, true),
                    eq(matchList.isFetchedMatchTimeline, false),
                ),
            )
            .limit(50)

        const collection = getTimelineCollection()
        let processed = 0

        for (const match of matches) {
            try {
                const region = extractRegion(match.matchId)
                const timeline = await getMatchTimeline(match.matchId, region, API_KEY)

                const matchInfoRows = await db
                    .select({ id: matchInfo.id })
                    .from(matchInfo)
                    .where(eq(matchInfo.matchListId, match.id))

                const participantMap = new Map<number, number>()
                for (let i = 0; i < matchInfoRows.length; i++) {
                    participantMap.set(i + 1, matchInfoRows[i]!.id)
                }

                const docs = []

                for (const [participantId, matchInfoId] of participantMap) {
                    const itemPurchases: Array<{ item_id: number; timestamp: number }> = []
                    const skillLevelUps: Array<{ skill_slot: number; timestamp: number }> = []

                    for (const frame of timeline.info.frames) {
                        for (const event of frame.events) {
                            if (event.participantId !== participantId) continue

                            if (event.type === 'ITEM_PURCHASED' && event.itemId) {
                                itemPurchases.push({
                                    item_id: event.itemId,
                                    timestamp: event.timestamp,
                                })
                            }

                            if (event.type === 'SKILL_LEVEL_UP' && event.skillSlot && event.levelUpType === 'NORMAL') {
                                skillLevelUps.push({
                                    skill_slot: event.skillSlot,
                                    timestamp: event.timestamp,
                                })
                            }
                        }
                    }

                    docs.push({
                        match_id: match.matchId,
                        match_list_id: match.id,
                        match_info_id: matchInfoId,
                        patch: match.gameVersion?.split('.').slice(0, 2).join('.') ?? '',
                        events: {
                            item_purchases: itemPurchases,
                            skill_level_ups: skillLevelUps,
                        },
                        created_at: new Date(),
                    })
                }

                if (docs.length > 0) {
                    await collection.insertMany(docs)
                }

                await db
                    .update(matchList)
                    .set({ isFetchedMatchTimeline: true, updatedAt: new Date() })
                    .where(eq(matchList.id, match.id))

                processed++
            } catch {
                // skip
            }
        }

        console.log(`[MatchTimeline] Processed ${processed}/${matches.length} matches`)
    },
    { connection: redis, concurrency: 1 },
)
