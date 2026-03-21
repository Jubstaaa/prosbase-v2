import { Worker } from 'bullmq'
import { db, matchList, matchInfo, teamMatchInfo, summoners } from '@prosbase/db'
import { eq, and } from 'drizzle-orm'
import { getMatchById } from '@prosbase/riot-api'
import type { Region, RiotMatchParticipant } from '@prosbase/types'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!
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

export const matchInfoWorker = new Worker(
    'match-info',
    async () => {
        console.log('[MatchInfo] Starting fetch cycle')

        const unfetched = await db
            .select({ id: matchList.id, matchId: matchList.matchId })
            .from(matchList)
            .where(eq(matchList.isFetchedMatchInfo, false))
            .limit(50)

        let processed = 0

        for (const match of unfetched) {
            try {
                const region = extractRegion(match.matchId)
                const data = await getMatchById(match.matchId, region, API_KEY)

                if (data.info.gameDuration < MIN_GAME_DURATION) {
                    await db
                        .update(matchList)
                        .set({ isFetchedMatchInfo: true, isFetchedMatchTimeline: true })
                        .where(eq(matchList.id, match.id))
                    continue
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
                    .where(eq(matchList.id, match.id))

                for (const team of data.info.teams) {
                    const bans = team.bans
                        .sort((a, b) => a.pickTurn - b.pickTurn)
                        .map((b) => b.championId)

                    await db
                        .insert(teamMatchInfo)
                        .values({
                            teamId: team.teamId,
                            matchListId: match.id,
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
                        .where(eq(summoners.puuid, p.puuid))
                        .limit(1)

                    const primaryStyle = p.perks.styles.find((s) => s.description === 'primaryStyle')
                    const subStyle = p.perks.styles.find((s) => s.description === 'subStyle')

                    await db
                        .insert(matchInfo)
                        .values({
                            gameName: p.riotIdGameName,
                            tagLine: p.riotIdTagline,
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
                            matchListId: match.id,
                            summonerId: summoner?.id ?? null,
                        })
                        .onConflictDoNothing()
                }

                processed++
            } catch {
                // skip match on error
            }
        }

        console.log(`[MatchInfo] Processed ${processed}/${unfetched.length} matches`)
    },
    { connection: redis, concurrency: 1 },
)
