import { db, matchInfo, matchList, teamMatchInfo, summoners, players } from '@prosbase/db'
import { eq, and, desc, sql, count as countFn, inArray, type SQL, isNull, isNotNull } from 'drizzle-orm'
import { getTimelineCollection } from '@prosbase/match-db'
import { fixRole } from '../lib/utils.ts'

export async function getProbuilds(filters: any) {
    const limit = Number(filters.limit) || 20
    const offset = (Number(filters.page || 1) - 1) * limit

    const miConditions: SQL[] = []
    if (filters.patch) miConditions.push(eq(matchInfo.patch, filters.patch))
    if (filters.championId) miConditions.push(eq(matchInfo.championId, Number(filters.championId)))
    if (filters.role) {
        const mapped = fixRole(filters.role)
        if (mapped) miConditions.push(eq(matchInfo.teamPosition, mapped))
    }

    const listConditions: SQL[] = [isNull(players.deathdate), ...miConditions]
    if (filters.region) listConditions.push(eq(summoners.region, filters.region.toUpperCase()))
    if (filters.playerSlug) listConditions.push(eq(players.slug, filters.playerSlug))

    const where = and(...listConditions)

    const rows = await db
            .select({
                matchId: matchList.matchId,
                matchListId: matchList.id,
                matchInfoId: matchInfo.id,
                gameDurationSeconds: matchList.gameDurationSeconds,
                gameStartTime: matchList.gameStartTime,
                gameVersion: matchList.gameVersion,
                championId: matchInfo.championId,
                champLevel: matchInfo.champLevel,
                teamId: matchInfo.teamId,
                teamPosition: matchInfo.teamPosition,
                kills: matchInfo.kills,
                deaths: matchInfo.deaths,
                assists: matchInfo.assists,
                totalMinionsKilled: matchInfo.totalMinionsKilled,
                totalAllyJungleMinionsKilled: matchInfo.totalAllyJungleMinionsKilled,
                totalEnemyJungleMinionsKilled: matchInfo.totalEnemyJungleMinionsKilled,
                goldEarned: matchInfo.goldEarned,
                item0: matchInfo.item0,
                item1: matchInfo.item1,
                item2: matchInfo.item2,
                item3: matchInfo.item3,
                item4: matchInfo.item4,
                item5: matchInfo.item5,
                item6: matchInfo.item6,
                roleBoundItem: matchInfo.roleBoundItem,
                summoner1Id: matchInfo.summoner1Id,
                summoner2Id: matchInfo.summoner2Id,
                primaryStyle: matchInfo.primaryStyle,
                primaryPerk1: matchInfo.primaryPerk1,
                subStyle: matchInfo.subStyle,
                rosterName: players.rosterName,
                playerSlug: players.slug,
                playerPhoto: players.photo,
                region: summoners.region,
                win: teamMatchInfo.win,
            })
            .from(matchInfo)
            .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
            .innerJoin(teamMatchInfo, and(
                eq(teamMatchInfo.matchListId, matchList.id),
                eq(teamMatchInfo.teamId, matchInfo.teamId),
            ))
            .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .innerJoin(players, eq(summoners.playerId, players.id))
            .where(where)
            .orderBy(desc(matchInfo.gameStartTime))
            .limit(limit)
            .offset(offset)

    const total = await countProbuilds(miConditions, filters)
    return { data: rows, total }
}

async function countProbuilds(miConditions: SQL[], filters: any): Promise<number> {
    if (!filters.region && !filters.playerSlug) {
        const [r] = await db
            .select({ total: countFn() })
            .from(matchInfo)
            .where(miConditions.length ? and(...miConditions) : undefined)
        return Number(r?.total ?? 0)
    }

    const conds: SQL[] = [isNull(players.deathdate), ...miConditions]
    if (filters.region) conds.push(eq(summoners.region, filters.region.toUpperCase()))
    if (filters.playerSlug) conds.push(eq(players.slug, filters.playerSlug))

    const [r] = await db
        .select({ total: countFn() })
        .from(matchInfo)
        .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(and(...conds))
    return Number(r?.total ?? 0)
}

export async function getCurrentPatch(): Promise<string | null> {
    const [row] = await db
        .select({ patch: matchInfo.patch })
        .from(matchInfo)
        .where(and(isNotNull(matchInfo.patch), isNotNull(matchInfo.gameStartTime)))
        .orderBy(desc(matchInfo.gameStartTime))
        .limit(1)
    return row?.patch ?? null
}

export async function getPatches(): Promise<string[]> {
    const rows = await db
        .select({ patch: matchInfo.patch })
        .from(matchInfo)
        .where(isNotNull(matchInfo.patch))
        .groupBy(matchInfo.patch)
        .orderBy(desc(sql`max(${matchInfo.gameStartTime})`))
    return rows.map((r) => r.patch as string)
}

export async function getProbuildDetail(matchId: string) {
    const match = await db.query.matchList.findFirst({
        where: eq(matchList.matchId, matchId),
    })

    if (!match) return null

    const [allPlayers, teamRows] = await Promise.all([
        db
            .select({
                id: matchInfo.id,
                championId: matchInfo.championId,
                champLevel: matchInfo.champLevel,
                teamId: matchInfo.teamId,
                teamPosition: matchInfo.teamPosition,
                kills: matchInfo.kills,
                deaths: matchInfo.deaths,
                assists: matchInfo.assists,
                totalMinionsKilled: matchInfo.totalMinionsKilled,
                totalAllyJungleMinionsKilled: matchInfo.totalAllyJungleMinionsKilled,
                totalEnemyJungleMinionsKilled: matchInfo.totalEnemyJungleMinionsKilled,
                totalDamageDealtToChampions: matchInfo.totalDamageDealtToChampions,
                visionScore: matchInfo.visionScore,
                goldEarned: matchInfo.goldEarned,
                item0: matchInfo.item0,
                item1: matchInfo.item1,
                item2: matchInfo.item2,
                item3: matchInfo.item3,
                item4: matchInfo.item4,
                item5: matchInfo.item5,
                item6: matchInfo.item6,
                roleBoundItem: matchInfo.roleBoundItem,
                summoner1Id: matchInfo.summoner1Id,
                summoner2Id: matchInfo.summoner2Id,
                primaryStyle: matchInfo.primaryStyle,
                primaryPerk1: matchInfo.primaryPerk1,
                primaryPerk2: matchInfo.primaryPerk2,
                primaryPerk3: matchInfo.primaryPerk3,
                primaryPerk4: matchInfo.primaryPerk4,
                subStyle: matchInfo.subStyle,
                subPerk1: matchInfo.subPerk1,
                subPerk2: matchInfo.subPerk2,
                runeOffense: matchInfo.runeOffense,
                runeFlex: matchInfo.runeFlex,
                runeDefense: matchInfo.runeDefense,
                gameName: matchInfo.gameName,
                tagLine: matchInfo.tagLine,
                rosterName: players.rosterName,
                playerSlug: players.slug,
                playerPhoto: players.photo,
            })
            .from(matchInfo)
            .leftJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .leftJoin(players, eq(summoners.playerId, players.id))
            .where(and(
                eq(matchInfo.matchListId, match.id),
                sql`(${players.id} IS NULL OR ${players.deathdate} IS NULL)`,
            )),
        db
            .select({
                teamId: teamMatchInfo.teamId,
                win: teamMatchInfo.win,
                baronKills: teamMatchInfo.baronKills,
                towerKills: teamMatchInfo.towerKills,
                dragonKills: teamMatchInfo.dragonKills,
                inhibitorKills: teamMatchInfo.inhibitorKills,
                ban1: teamMatchInfo.ban1,
                ban2: teamMatchInfo.ban2,
                ban3: teamMatchInfo.ban3,
                ban4: teamMatchInfo.ban4,
                ban5: teamMatchInfo.ban5,
            })
            .from(teamMatchInfo)
            .where(eq(teamMatchInfo.matchListId, match.id)),
    ])

    let timelineMap = new Map<number, { itemPurchases: Array<{ itemId: number; timestamp: number }>; skillLevelUps: Array<{ skillSlot: number; timestamp: number }> }>()

    if (allPlayers.length > 0) {
        try {
            const collection = getTimelineCollection()
            const matchInfoIds = allPlayers.map(p => p.id)
            const timelineDocs = await collection.find({
                match_info_id: { $in: matchInfoIds },
            }).toArray()

            for (const doc of timelineDocs) {
                timelineMap.set(doc.match_info_id, {
                    itemPurchases: doc.events.item_purchases.map(e => ({ itemId: e.item_id, timestamp: e.timestamp })),
                    skillLevelUps: doc.events.skill_level_ups.map(e => ({ skillSlot: e.skill_slot, timestamp: e.timestamp })),
                })
            }
        } catch {}
    }

    const posOrder: Record<string, number> = { top: 0, jungle: 1, middle: 2, bottom: 3, utility: 4 }

    const mapPlayer = (p: typeof allPlayers[0]) => ({
        ...p,
        timeline: timelineMap.get(p.id) ?? null,
    })

    const team100 = allPlayers
        .filter(p => p.teamId === 100)
        .sort((a, b) => (posOrder[a.teamPosition?.toLowerCase() ?? ''] ?? 5) - (posOrder[b.teamPosition?.toLowerCase() ?? ''] ?? 5))
        .map(mapPlayer)

    const team200 = allPlayers
        .filter(p => p.teamId === 200)
        .sort((a, b) => (posOrder[a.teamPosition?.toLowerCase() ?? ''] ?? 5) - (posOrder[b.teamPosition?.toLowerCase() ?? ''] ?? 5))
        .map(mapPlayer)

    const teamInfo100 = teamRows.find(t => t.teamId === 100)
    const teamInfo200 = teamRows.find(t => t.teamId === 200)

    return {
        matchId: match.matchId,
        gameDurationSeconds: match.gameDurationSeconds,
        gameVersion: match.gameVersion,
        teams: [
            { teamId: 100, win: teamInfo100?.win, objectives: teamInfo100, players: team100 },
            { teamId: 200, win: teamInfo200?.win, objectives: teamInfo200, players: team200 },
        ],
    }
}
