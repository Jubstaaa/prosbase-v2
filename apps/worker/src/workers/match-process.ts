import { Worker } from 'bullmq'
import { db, matchList, matchInfo, teamMatchInfo, summoners } from '@prosbase/db'
import { getTimelineCollection } from '@prosbase/match-db'
import { eq } from 'drizzle-orm'
import { getMatchById, getMatchTimeline } from '@prosbase/riot-api'
import type { Region, RiotMatchParticipant } from '@prosbase/types'
import { redis } from '../redis.ts'
import { dataRedis } from '../data-redis.ts'

const MIN_GAME_DURATION = 300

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

function computeKda(p: RiotMatchParticipant): number {
    return p.deaths === 0
        ? p.kills + p.assists
        : Math.round(((p.kills + p.assists) / p.deaths) * 100) / 100
}

export const matchProcessWorker = new Worker(
    'match-process',
    async (job) => {
        const { matchListId, matchId } = job.data as { matchListId: number; matchId: string }
        const region = extractRegion(matchId)

        const data = await getMatchById(matchId, region)

        if (data.info.gameDuration < MIN_GAME_DURATION) {
            await db
                .update(matchList)
                .set({ isFetchedMatchInfo: true, isFetchedMatchTimeline: true })
                .where(eq(matchList.id, matchListId))
            return
        }

        const durationMinutes = Math.floor(data.info.gameDuration / 60)
        const durationSeconds = data.info.gameDuration % 60

        await db
            .update(matchList)
            .set({
                gameStartTime: new Date(data.info.gameStartTimestamp),
                gameDurationMinutes: durationMinutes,
                gameDurationSeconds: durationSeconds,
                gameVersion: data.info.gameVersion,
                isFetchedMatchInfo: true,
                updatedAt: new Date(),
            })
            .where(eq(matchList.id, matchListId))

        for (const team of data.info.teams) {
            const bans = team.bans
                .sort((a, b) => a.pickTurn - b.pickTurn)
                .map((b) => b.championId)

            await db
                .insert(teamMatchInfo)
                .values({
                    teamId: team.teamId,
                    matchListId,
                    win: team.win,
                    baronKills: team.objectives.baron.kills,
                    dragonKills: team.objectives.dragon.kills,
                    towerKills: team.objectives.tower.kills,
                    inhibitorKills: team.objectives.inhibitor.kills,
                    riftHeraldKills: team.objectives.riftHerald.kills,
                    voidMonsterKills: team.objectives.horde?.kills ?? 0,
                    ban1: bans[0] ?? null,
                    ban2: bans[1] ?? null,
                    ban3: bans[2] ?? null,
                    ban4: bans[3] ?? null,
                    ban5: bans[4] ?? null,
                })
                .onConflictDoNothing()
        }

        for (const p of data.info.participants) {
            const [summoner] = await db
                .select({ id: summoners.id })
                .from(summoners)
                .where(eq(summoners.id, p.puuid))
                .limit(1)

            const primaryStyle = p.perks.styles.find((s) => s.description === 'primaryStyle')
            const subStyle = p.perks.styles.find((s) => s.description === 'subStyle')

            await db
                .insert(matchInfo)
                .values({
                    gameName: p.riotIdGameName,
                    tagLine: p.riotIdTagline,
                    puuid: p.puuid,
                    champLevel: p.champLevel,
                    championId: p.championId,
                    teamId: p.teamId,
                    teamPosition: p.teamPosition,
                    kills: p.kills,
                    deaths: p.deaths,
                    assists: p.assists,
                    kda: computeKda(p),
                    item0: p.item0,
                    item1: p.item1,
                    item2: p.item2,
                    item3: p.item3,
                    item4: p.item4,
                    item5: p.item5,
                    item6: p.item6,
                    roleBoundItem: (p as any).roleBoundItem ?? null,
                    goldEarned: p.goldEarned,
                    goldPerMinute: durationMinutes > 0 ? Math.round((p.goldEarned / durationMinutes) * 100) / 100 : 0,
                    totalMinionsKilled: p.totalMinionsKilled,
                    totalAllyJungleMinionsKilled: p.totalAllyJungleMinionsKilled,
                    totalEnemyJungleMinionsKilled: p.totalEnemyJungleMinionsKilled,
                    totalDamageDealt: p.totalDamageDealt,
                    totalDamageDealtToChampions: p.totalDamageDealtToChampions,
                    totalDamageTaken: p.totalDamageTaken,
                    damagePerMinute: durationMinutes > 0 ? Math.round((p.totalDamageDealtToChampions / durationMinutes) * 100) / 100 : 0,
                    wardsKilled: p.wardsKilled,
                    wardsPlaced: p.wardsPlaced,
                    visionScore: p.visionScore,
                    doubleKills: p.doubleKills,
                    tripleKills: p.tripleKills,
                    quadraKills: p.quadraKills,
                    pentaKills: p.pentaKills,
                    summoner1Id: p.summoner1Id,
                    summoner2Id: p.summoner2Id,
                    summoner1Casts: p.summoner1Casts,
                    summoner2Casts: p.summoner2Casts,
                    primaryStyle: primaryStyle?.style ?? null,
                    primaryPerk1: primaryStyle?.selections[0]?.perk ?? null,
                    primaryPerk2: primaryStyle?.selections[1]?.perk ?? null,
                    primaryPerk3: primaryStyle?.selections[2]?.perk ?? null,
                    primaryPerk4: primaryStyle?.selections[3]?.perk ?? null,
                    subStyle: subStyle?.style ?? null,
                    subPerk1: subStyle?.selections[0]?.perk ?? null,
                    subPerk2: subStyle?.selections[1]?.perk ?? null,
                    runeDefense: p.perks.statPerks.defense,
                    runeFlex: p.perks.statPerks.flex,
                    runeOffense: p.perks.statPerks.offense,
                    matchListId,
                    summonerId: summoner?.id ?? null,
                    gameStartTime: new Date(data.info.gameStartTimestamp),
                    patch: data.info.gameVersion ? data.info.gameVersion.split('.').slice(0, 2).join('.') : null,
                })
                .onConflictDoNothing()
        }

        // ━━━ TIMELINE ━━━
        try {
            const timeline = await getMatchTimeline(matchId, region)

            const matchInfoRows = await db
                .select({ id: matchInfo.id })
                .from(matchInfo)
                .where(eq(matchInfo.matchListId, matchListId))
                .orderBy(matchInfo.id)

            const participantMap = new Map<number, number>()
            for (let i = 0; i < matchInfoRows.length; i++) {
                participantMap.set(i + 1, matchInfoRows[i]!.id)
            }

            const collection = getTimelineCollection()
            const docs = []

            for (const [participantId, matchInfoId] of participantMap) {
                const itemPurchases: Array<{ item_id: number; timestamp: number }> = []
                const skillLevelUps: Array<{ skill_slot: number; timestamp: number }> = []

                for (const frame of timeline.info.frames) {
                    for (const event of frame.events) {
                        if (event.participantId !== participantId) continue

                        if (event.type === 'ITEM_PURCHASED' && event.itemId) {
                            itemPurchases.push({ item_id: event.itemId, timestamp: event.timestamp })
                        }

                        if (event.type === 'SKILL_LEVEL_UP' && event.skillSlot && event.levelUpType === 'NORMAL') {
                            skillLevelUps.push({ skill_slot: event.skillSlot, timestamp: event.timestamp })
                        }
                    }
                }

                docs.push({
                    match_id: matchId,
                    match_list_id: matchListId,
                    match_info_id: matchInfoId,
                    patch: data.info.gameVersion?.split('.').slice(0, 2).join('.') ?? '',
                    events: { item_purchases: itemPurchases, skill_level_ups: skillLevelUps },
                    created_at: new Date(),
                })
            }

            if (docs.length > 0) {
                await collection.insertMany(docs)
            }

            await db
                .update(matchList)
                .set({ isFetchedMatchTimeline: true, updatedAt: new Date() })
                .where(eq(matchList.id, matchListId))
        } catch {
            // timeline fetch failed - info is still saved, timeline can be retried
        }

        // No cache purge here: probuilds uses cursor pagination (dup-safe) and a short
        // TTL, so new matches surface within the TTL without invalidating the cache on
        // every match (which would defeat caching under load).
    },
    { connection: redis, concurrency: 3, lockDuration: 30000, stalledInterval: 15000 },
)
