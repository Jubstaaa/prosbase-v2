import { db, matchInfo, matchList, teamMatchInfo, summoners, players, summonerRegions } from '@prosbase/db'
import { eq, and, isNotNull, desc, inArray } from 'drizzle-orm'
import { getTimelineCollection } from '@prosbase/match-db'

interface ProbuildsFilters {
    championId?: number
    role?: string
    region?: string
    page: number
    limit: number
}

export async function getProbuilds(filters: ProbuildsFilters) {
    const page = Math.max(1, filters.page)
    const limit = Math.min(200, Math.max(1, filters.limit))
    const offset = (page - 1) * limit

    const conditions = [
        isNotNull(summoners.playerId),
        isNotNull(matchInfo.championId),
    ]

    if (filters.championId) {
        conditions.push(eq(matchInfo.championId, filters.championId))
    }

    if (filters.role) {
        conditions.push(eq(matchInfo.teamPosition, filters.role))
    }

    if (filters.region) {
        conditions.push(eq(summonerRegions.region, filters.region))
    }

    const rows = await db
        .select({
            matchInfoId: matchInfo.id,
            gameName: matchInfo.gameName,
            tagLine: matchInfo.tagLine,
            championId: matchInfo.championId,
            champLevel: matchInfo.champLevel,
            kills: matchInfo.kills,
            deaths: matchInfo.deaths,
            assists: matchInfo.assists,
            kda: matchInfo.kda,
            item0: matchInfo.item0,
            item1: matchInfo.item1,
            item2: matchInfo.item2,
            item3: matchInfo.item3,
            item4: matchInfo.item4,
            item5: matchInfo.item5,
            item6: matchInfo.item6,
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
            teamPosition: matchInfo.teamPosition,
            totalMinionsKilled: matchInfo.totalMinionsKilled,
            goldEarned: matchInfo.goldEarned,
            visionScore: matchInfo.visionScore,
            totalDamageDealtToChampions: matchInfo.totalDamageDealtToChampions,
            teamId: matchInfo.teamId,
            matchListId: matchInfo.matchListId,
            matchId: matchList.matchId,
            gameStartTime: matchList.gameStartTime,
            gameDurationMinutes: matchList.gameDurationMinutes,
            gameDurationSeconds: matchList.gameDurationSeconds,
            gameVersion: matchList.gameVersion,
            playerId: players.id,
            playerSlug: players.slug,
            playerName: players.rosterName,
            playerPhoto: players.photo,
            summonerId: summoners.id,
            region: summonerRegions.region,
        })
        .from(matchInfo)
        .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
        .innerJoin(players, eq(summoners.playerId, players.id))
        .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
        .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
        .where(and(...conditions))
        .orderBy(desc(matchList.gameStartTime))
        .limit(limit)
        .offset(offset)

    if (rows.length === 0) return []

    const matchListIds = [...new Set(rows.map((r) => r.matchListId!).filter(Boolean))]

    const [opponents, teamResults] = await Promise.all([
        db
            .select({
                matchListId: matchInfo.matchListId,
                teamId: matchInfo.teamId,
                championId: matchInfo.championId,
                teamPosition: matchInfo.teamPosition,
            })
            .from(matchInfo)
            .where(inArray(matchInfo.matchListId, matchListIds)),
        db
            .select({
                matchListId: teamMatchInfo.matchListId,
                teamId: teamMatchInfo.teamId,
                win: teamMatchInfo.win,
            })
            .from(teamMatchInfo)
            .where(inArray(teamMatchInfo.matchListId, matchListIds)),
    ])

    const winMap = new Map<string, boolean>()
    for (const tr of teamResults) {
        winMap.set(`${tr.matchListId}-${tr.teamId}`, tr.win ?? false)
    }

    const opponentMap = new Map<string, number | null>()
    for (const opp of opponents) {
        opponentMap.set(`${opp.matchListId}-${opp.teamId}-${opp.teamPosition}`, opp.championId)
    }

    return rows.map((row) => {
        const win = winMap.get(`${row.matchListId}-${row.teamId}`) ?? false
        const enemyTeamId = row.teamId === 100 ? 200 : 100
        const enemyChampionId = opponentMap.get(`${row.matchListId}-${enemyTeamId}-${row.teamPosition}`)

        return {
            matchId: row.matchId,
            gameStartTime: row.gameStartTime,
            gameDuration: row.gameDurationSeconds,
            gameVersion: row.gameVersion,
            win,
            player: {
                id: row.playerId,
                slug: row.playerSlug,
                name: row.playerName,
                photo: row.playerPhoto,
            },
            region: row.region,
            championId: row.championId,
            enemyChampionId: enemyChampionId ?? null,
            role: row.teamPosition,
            stats: {
                kills: row.kills,
                deaths: row.deaths,
                assists: row.assists,
                kda: row.kda,
                champLevel: row.champLevel,
                cs: row.totalMinionsKilled,
                gold: row.goldEarned,
                visionScore: row.visionScore,
                damage: row.totalDamageDealtToChampions,
            },
            items: [row.item0, row.item1, row.item2, row.item3, row.item4, row.item5, row.item6],
            summoners: [row.summoner1Id, row.summoner2Id],
            runes: {
                primaryStyle: row.primaryStyle,
                primaryPerks: [row.primaryPerk1, row.primaryPerk2, row.primaryPerk3, row.primaryPerk4],
                subStyle: row.subStyle,
                subPerks: [row.subPerk1, row.subPerk2],
                shards: [row.runeOffense, row.runeFlex, row.runeDefense],
            },
            matchInfoId: row.matchInfoId,
        }
    })
}

export async function getProbuildDetail(matchId: string, summonerId: number) {
    const [row] = await db
        .select({
            matchInfoId: matchInfo.id,
            matchListId: matchInfo.matchListId,
        })
        .from(matchInfo)
        .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
        .where(and(eq(matchList.matchId, matchId), eq(matchInfo.summonerId, summonerId)))
        .limit(1)

    if (!row) return null

    const collection = getTimelineCollection()
    const timeline = await collection.findOne({ match_info_id: row.matchInfoId })

    return {
        matchInfoId: row.matchInfoId,
        skillOrder: timeline?.events?.skill_level_ups ?? [],
        itemTimeline: timeline?.events?.item_purchases ?? [],
    }
}
