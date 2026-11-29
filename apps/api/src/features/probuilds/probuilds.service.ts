import type { CursorResponse } from '@prosbase/shared/api'
import type {
    ProbuildDetail,
    ProbuildListRow,
    ProbuildTimeline,
} from '@prosbase/shared/player'

import {
    db,
    matchInfo,
    matchList,
    players,
    summoners,
    teamMatchInfo,
} from '@prosbase/db'
import { getTimelineCollection } from '@prosbase/match-db'
import { tiersAtOrAbove } from '@prosbase/shared/constants'
import {
    and,
    desc,
    eq,
    inArray,
    isNotNull,
    isNull,
    lt,
    or,
    sql,
    type SQL,
} from 'drizzle-orm'

import { getPatchesWithLastPlayed } from '../../domain/patches.ts'
import { playerSlugIs } from '../../domain/player-slug.ts'
import { NotFoundError } from '../../lib/errors.ts'
import {
    cursorResponse,
    decodeCursor,
    encodeCursor,
} from '../../lib/pagination.ts'
import { createLogger } from '../../logger.ts'
import { cacheRedis } from '../../redis.ts'

const log = createLogger('probuilds')

interface ProbuildDetailResult {
    detail: ProbuildDetail
    timelineFailed: boolean
}

function fixRole(role: string | undefined): string | undefined {
    if (!role) return undefined
    const map: Record<string, string> = {
        bot: 'BOTTOM',
        jungle: 'JUNGLE',
        mid: 'MIDDLE',
        support: 'UTILITY',
        top: 'TOP',
    }
    return map[role.toLowerCase()] ?? role.toUpperCase()
}

const participantBuildColumns = {
    assists: matchInfo.assists,
    championId: matchInfo.championId,
    champLevel: matchInfo.champLevel,
    deaths: matchInfo.deaths,
    goldEarned: matchInfo.goldEarned,
    item0: matchInfo.item0,
    item1: matchInfo.item1,
    item2: matchInfo.item2,
    item3: matchInfo.item3,
    item4: matchInfo.item4,
    item5: matchInfo.item5,
    item6: matchInfo.item6,
    kills: matchInfo.kills,
    primaryPerk1: matchInfo.primaryPerk1,
    primaryStyle: matchInfo.primaryStyle,
    roleBoundItem: matchInfo.roleBoundItem,
    subStyle: matchInfo.subStyle,
    summoner1Id: matchInfo.summoner1Id,
    summoner2Id: matchInfo.summoner2Id,
    teamId: matchInfo.teamId,
    teamPosition: matchInfo.teamPosition,
    totalAllyJungleMinionsKilled: matchInfo.totalAllyJungleMinionsKilled,
    totalEnemyJungleMinionsKilled: matchInfo.totalEnemyJungleMinionsKilled,
    totalMinionsKilled: matchInfo.totalMinionsKilled,
}

interface ProbuildFilters {
    championId?: number | undefined
    cursor?: string | undefined
    limit: number
    patch?: string | undefined
    playerSlug?: string | undefined
    rank?: string | undefined
    region?: string | undefined
    role?: string | undefined
}

export async function getLatestMatchEnd(): Promise<Date | null> {
    const [row] = await db
        .select({
            durationMinutes: matchList.gameDurationMinutes,
            durationSeconds: matchList.gameDurationSeconds,
            gameStartTime: matchList.gameStartTime,
        })
        .from(matchList)
        .where(
            and(
                eq(matchList.isFetchedMatchInfo, true),
                isNotNull(matchList.gameStartTime)
            )
        )
        .orderBy(desc(matchList.gameStartTime))
        .limit(1)

    if (!row?.gameStartTime) return null

    const durationMs =
        ((row.durationMinutes ?? 0) * 60 + (row.durationSeconds ?? 0)) * 1000
    return new Date(row.gameStartTime.getTime() + durationMs)
}

export async function getPatchesByLastPlayed(): Promise<string[]> {
    return (await getPatchesWithLastPlayed()).map(({ patch }) => patch)
}

export async function getProbuilds(
    filters: ProbuildFilters
): Promise<CursorResponse<ProbuildListRow<Date>>> {
    const { limit } = filters
    const cursor = decodeCursor(filters.cursor)

    const miConditions: SQL[] = []
    if (filters.patch) miConditions.push(eq(matchInfo.patch, filters.patch))
    if (filters.championId)
        miConditions.push(eq(matchInfo.championId, filters.championId))
    if (filters.role) {
        const mapped = fixRole(filters.role)
        if (mapped) miConditions.push(eq(matchInfo.teamPosition, mapped))
    }

    const listConditions: SQL[] = [
        isNull(players.deathdate),
        isNotNull(matchInfo.gameStartTime),
        ...miConditions,
    ]
    if (filters.region)
        listConditions.push(eq(summoners.region, filters.region.toUpperCase()))
    if (filters.playerSlug)
        listConditions.push(playerSlugIs(filters.playerSlug))
    if (filters.rank) {
        const allowed = tiersAtOrAbove(filters.rank)
        if (allowed)
            listConditions.push(
                inArray(
                    sql`upper(split_part(${summoners.rank}, ' ', 1))`,
                    allowed
                )
            )
    }
    if (cursor) {
        const cd = new Date(cursor.value)
        const keyset = or(
            lt(matchInfo.gameStartTime, cd),
            and(eq(matchInfo.gameStartTime, cd), lt(matchInfo.id, cursor.id))
        )
        if (keyset) listConditions.push(keyset)
    }

    const where = and(...listConditions)

    const rows = await db
        .select({
            gameDurationMinutes: matchList.gameDurationMinutes,
            gameDurationSeconds: matchList.gameDurationSeconds,
            gameStartTime: matchList.gameStartTime,
            gameVersion: matchList.gameVersion,
            matchId: matchList.matchId,
            matchInfoId: matchInfo.id,
            matchListId: matchList.id,
            ...participantBuildColumns,
            playerPhoto: players.photo,
            playerSlug: players.slug,
            region: summoners.region,
            rosterName: players.rosterName,
            win: teamMatchInfo.win,
        })
        .from(matchInfo)
        .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
        .innerJoin(
            teamMatchInfo,
            and(
                eq(teamMatchInfo.matchListId, matchList.id),
                eq(teamMatchInfo.teamId, matchInfo.teamId)
            )
        )
        .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(where)
        .orderBy(desc(matchInfo.gameStartTime), desc(matchInfo.id))
        .limit(limit + 1)

    const head = rows[0]
    const freshness =
        cursor || !head
            ? undefined
            : {
                  patch: head.gameVersion
                      ? head.gameVersion.split('.').slice(0, 2).join('.')
                      : null,
                  updatedAt: head.gameStartTime
                      ? new Date(
                            head.gameStartTime.getTime() +
                                ((head.gameDurationMinutes ?? 0) * 60 +
                                    (head.gameDurationSeconds ?? 0)) *
                                    1000
                        ).toISOString()
                      : null,
              }

    return cursorResponse(
        rows,
        limit,
        row => {
            if (!row.gameStartTime) {
                throw new Error(`Match ${row.matchId} has no start time`)
            }
            return encodeCursor(row.gameStartTime, row.matchInfoId)
        },
        freshness
    )
}

const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

export async function getProbuildDetail(
    matchId: string
): Promise<ProbuildDetailResult> {
    const match = await db.query.matchList.findFirst({
        where: eq(matchList.matchId, matchId),
    })

    if (!match) throw new NotFoundError('Not found')

    const [allPlayers, teamRows] = await Promise.all([
        db
            .select({
                id: matchInfo.id,
                ...participantBuildColumns,
                gameName: matchInfo.gameName,
                playerPhoto: players.photo,
                playerSlug: players.slug,
                primaryPerk2: matchInfo.primaryPerk2,
                primaryPerk3: matchInfo.primaryPerk3,
                primaryPerk4: matchInfo.primaryPerk4,
                rosterName: players.rosterName,
                runeDefense: matchInfo.runeDefense,
                runeFlex: matchInfo.runeFlex,
                runeOffense: matchInfo.runeOffense,
                subPerk1: matchInfo.subPerk1,
                subPerk2: matchInfo.subPerk2,
                tagLine: matchInfo.tagLine,
                totalDamageDealtToChampions:
                    matchInfo.totalDamageDealtToChampions,
                visionScore: matchInfo.visionScore,
            })
            .from(matchInfo)
            .leftJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .leftJoin(players, eq(summoners.playerId, players.id))
            .where(
                and(
                    eq(matchInfo.matchListId, match.id),
                    sql`(${players.id} IS NULL OR ${players.deathdate} IS NULL)`
                )
            ),
        db
            .select({
                ban1: teamMatchInfo.ban1,
                ban2: teamMatchInfo.ban2,
                ban3: teamMatchInfo.ban3,
                ban4: teamMatchInfo.ban4,
                ban5: teamMatchInfo.ban5,
                baronKills: teamMatchInfo.baronKills,
                dragonKills: teamMatchInfo.dragonKills,
                inhibitorKills: teamMatchInfo.inhibitorKills,
                riftHeraldKills: teamMatchInfo.riftHeraldKills,
                teamId: teamMatchInfo.teamId,
                towerKills: teamMatchInfo.towerKills,
                voidMonsterKills: teamMatchInfo.voidMonsterKills,
                win: teamMatchInfo.win,
            })
            .from(teamMatchInfo)
            .where(eq(teamMatchInfo.matchListId, match.id)),
    ])

    let timelineFailed = false
    const timelineMap = new Map<number, ProbuildTimeline>()

    if (allPlayers.length > 0) {
        try {
            const collection = getTimelineCollection()
            const matchInfoIds = allPlayers.map(p => p.id)
            const timelineDocs = await collection
                .find({
                    match_info_id: { $in: matchInfoIds },
                })
                .toArray()

            for (const doc of timelineDocs) {
                timelineMap.set(doc.match_info_id, {
                    itemPurchases: doc.events.item_purchases.map(e => ({
                        itemId: e.item_id,
                        timestamp: e.timestamp,
                    })),
                    skillLevelUps: doc.events.skill_level_ups.map(e => ({
                        skillSlot: e.skill_slot,
                        timestamp: e.timestamp,
                    })),
                })
            }
        } catch (error) {
            timelineFailed = true
            log.error(
                { err: error, matchId },
                `Timeline load failed for ${matchId}`
            )
        }
    }

    const posOrder: Record<string, number> = {
        bottom: 3,
        jungle: 1,
        middle: 2,
        top: 0,
        utility: 4,
    }

    const mapPlayer = (p: (typeof allPlayers)[0]) => ({
        ...p,
        timeline: timelineMap.get(p.id) ?? null,
    })

    const team100 = allPlayers
        .filter(p => p.teamId === 100)
        .sort(
            (a, b) =>
                (posOrder[a.teamPosition?.toLowerCase() ?? ''] ?? 5) -
                (posOrder[b.teamPosition?.toLowerCase() ?? ''] ?? 5)
        )
        .map(mapPlayer)

    const team200 = allPlayers
        .filter(p => p.teamId === 200)
        .sort(
            (a, b) =>
                (posOrder[a.teamPosition?.toLowerCase() ?? ''] ?? 5) -
                (posOrder[b.teamPosition?.toLowerCase() ?? ''] ?? 5)
        )
        .map(mapPlayer)

    const teamInfo100 = teamRows.find(t => t.teamId === 100)
    const teamInfo200 = teamRows.find(t => t.teamId === 200)

    return {
        detail: {
            gameDurationMinutes: match.gameDurationMinutes,
            gameDurationSeconds: match.gameDurationSeconds,
            gameVersion: match.gameVersion,
            matchId: match.matchId,
            teams: [
                {
                    objectives: teamInfo100,
                    players: team100,
                    teamId: 100,
                    win: teamInfo100?.win,
                },
                {
                    objectives: teamInfo200,
                    players: team200,
                    teamId: 200,
                    win: teamInfo200?.win,
                },
            ],
        },
        timelineFailed,
    }
}

export async function patchExists(patch: string): Promise<boolean> {
    if (!PATCH_PATTERN.test(patch)) return false

    const cacheKey = `patch-exists:${patch}`

    const cached = await cacheRedis.get(cacheKey).catch(() => null)
    if (cached !== null) return cached === '1'

    const [row] = await db
        .select({ patch: matchInfo.patch })
        .from(matchInfo)
        .where(eq(matchInfo.patch, patch))
        .limit(1)

    const exists = Boolean(row)

    await cacheRedis
        .set(cacheKey, exists ? '1' : '0', 'EX', exists ? 86400 : 300)
        .catch(() => null)

    return exists
}
