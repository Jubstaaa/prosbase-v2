import { db, matchInfo, matchList, teamMatchInfo, summoners, players } from '@prosbase/db'
import { eq, and, desc, sql, inArray, type SQL, isNull, isNotNull, lt, or } from 'drizzle-orm'
import { getTimelineCollection } from '@prosbase/match-db'
import { cursorResponse, encodeCursor, decodeCursor } from '../../lib/pagination.ts'
import { cacheRedis, redis } from '../../redis.ts'
import { NotFoundError } from '../../lib/errors.ts'
import { playerSlugIs } from '../../lib/player-slug.ts'
import { tiersAtOrAbove } from '@prosbase/shared'
import type { CursorResponse, ProbuildDetail, ProbuildFilters, ProbuildListRow, ProbuildTimeline } from '@prosbase/shared'
import { createLogger } from '../../logger.ts'

const log = createLogger('probuilds')

function fixRole(role: string | undefined): string | undefined {
    if (!role) return undefined
    const map: Record<string, string> = {
        mid: 'MIDDLE',
        bot: 'BOTTOM',
        support: 'UTILITY',
        top: 'TOP',
        jungle: 'JUNGLE',
    }
    return map[role.toLowerCase()] ?? role.toUpperCase()
}

interface ProbuildDetailResult {
    timelineFailed: boolean
    detail: ProbuildDetail
}

export async function getProbuilds(filters: ProbuildFilters): Promise<CursorResponse<ProbuildListRow<Date>>> {
    const limit = Number(filters.limit) || 20
    const cursor = decodeCursor(filters.cursor)

    const miConditions: SQL[] = []
    if (filters.patch) miConditions.push(eq(matchInfo.patch, filters.patch))
    if (filters.championId) miConditions.push(eq(matchInfo.championId, Number(filters.championId)))
    if (filters.role) {
        const mapped = fixRole(filters.role)
        if (mapped) miConditions.push(eq(matchInfo.teamPosition, mapped))
    }

    const listConditions: SQL[] = [isNull(players.deathdate), isNotNull(matchInfo.gameStartTime), ...miConditions]
    if (filters.region) listConditions.push(eq(summoners.region, filters.region.toUpperCase()))
    if (filters.playerSlug) listConditions.push(playerSlugIs(filters.playerSlug))
    if (filters.rank) {
        const allowed = tiersAtOrAbove(filters.rank)
        if (allowed) listConditions.push(inArray(sql`upper(split_part(${summoners.rank}, ' ', 1))`, allowed))
    }
    if (cursor) {
        const cd = new Date(cursor.value)
        const keyset = or(lt(matchInfo.gameStartTime, cd), and(eq(matchInfo.gameStartTime, cd), lt(matchInfo.id, cursor.id)))
        if (keyset) listConditions.push(keyset)
    }

    const where = and(...listConditions)

    const rows = await db
        .select({
            matchId: matchList.matchId,
            matchListId: matchList.id,
            matchInfoId: matchInfo.id,
            gameDurationMinutes: matchList.gameDurationMinutes,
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
        .innerJoin(teamMatchInfo, and(eq(teamMatchInfo.matchListId, matchList.id), eq(teamMatchInfo.teamId, matchInfo.teamId)))
        .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(where)
        .orderBy(desc(matchInfo.gameStartTime), desc(matchInfo.id))
        .limit(limit + 1)

    // Only the first page carries freshness: later pages walk backwards in time, so their
    // newest row says nothing about how current the list is. The head row is already
    // sorted newest-first here, so this costs no extra query.
    const head = rows[0]
    const freshness =
        cursor || !head
            ? undefined
            : {
                  updatedAt: head.gameStartTime
                      ? new Date(
                            head.gameStartTime.getTime() + ((head.gameDurationMinutes ?? 0) * 60 + (head.gameDurationSeconds ?? 0)) * 1000,
                        ).toISOString()
                      : null,
                  patch: head.gameVersion ? head.gameVersion.split('.').slice(0, 2).join('.') : null,
              }

    return cursorResponse(rows, limit, (row) => encodeCursor(row.gameStartTime as Date, row.matchInfoId), freshness)
}

// Ordering by the indexed start time and adding the duration in JS keeps this to an
// index scan on one row. Two reasons not to compute it in SQL: max() of an expression
// would scan the table, and a raw sql<Date> comes back as a string because drizzle only
// converts values it can tie to a column.
export async function getLatestMatchEnd(): Promise<Date | null> {
    const [row] = await db
        .select({
            gameStartTime: matchList.gameStartTime,
            durationMinutes: matchList.gameDurationMinutes,
            durationSeconds: matchList.gameDurationSeconds,
        })
        .from(matchList)
        .where(and(eq(matchList.isFetchedMatchInfo, true), isNotNull(matchList.gameStartTime)))
        .orderBy(desc(matchList.gameStartTime))
        .limit(1)

    if (!row?.gameStartTime) return null

    const durationMs = ((row.durationMinutes ?? 0) * 60 + (row.durationSeconds ?? 0)) * 1000
    return new Date(row.gameStartTime.getTime() + durationMs)
}

// A plain GROUP BY over patch measured 12.6s on production: Postgres has no skip scan, so
// it reads all 7.4M rows to find ~56 distinct values. Walking the (patch, game_start_time)
// index one distinct value at a time — each step an index-only scan for the next patch
// greater than the last — returns the same list in 3.9ms.
export async function getPatchesByLastPlayed(): Promise<string[]> {
    const rows = await db.execute(sql`
        WITH RECURSIVE p AS (
            SELECT (SELECT min(patch) FROM summoners_match_info WHERE patch IS NOT NULL) AS patch
            UNION ALL
            SELECT (SELECT min(patch) FROM summoners_match_info WHERE patch > p.patch)
            FROM p WHERE p.patch IS NOT NULL
        )
        SELECT patch FROM (
            SELECT patch,
                   (SELECT max(game_start_time) FROM summoners_match_info m WHERE m.patch = p.patch) AS last_seen
            FROM p WHERE patch IS NOT NULL
        ) ordered
        ORDER BY last_seen DESC NULLS LAST
    `)

    return [...rows].map((row) => String((row as { patch: string }).patch))
}

const LATEST_PATCH_KEY = 'latest-patch'

// The patch of the newest recorded game, via the game_start_time index (~60ms). Cached
// briefly: it changes once every two weeks. The cache only saves that query, so a Redis
// failure on either side falls back to running it.
export async function getLatestPatch(): Promise<string | null> {
    const cached = await redis.get(LATEST_PATCH_KEY).catch(() => null)
    if (cached) return cached

    const [row] = await db
        .select({ patch: matchInfo.patch })
        .from(matchInfo)
        .where(and(isNotNull(matchInfo.gameStartTime), isNotNull(matchInfo.patch)))
        .orderBy(desc(matchInfo.gameStartTime))
        .limit(1)

    if (row?.patch) await redis.set(LATEST_PATCH_KEY, row.patch, 'EX', 600).catch(() => null)
    return row?.patch ?? null
}

const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

// Validating one patch must not cost what listing them all costs: this existence check is
// an index-only scan at 2ms warm, and meta resolution sits in the SSR path, where a slow
// answer is served as a 503.
export async function patchExists(patch: string): Promise<boolean> {
    if (!PATCH_PATTERN.test(patch)) return false

    const cacheKey = `patch-exists:${patch}`
    // A cache failure only costs the index scan; the cache middleware logs an outage of this Redis.
    const cached = await cacheRedis.get(cacheKey).catch(() => null)
    if (cached !== null) return cached === '1'

    const [row] = await db.select({ patch: matchInfo.patch }).from(matchInfo).where(eq(matchInfo.patch, patch)).limit(1)

    const exists = Boolean(row)

    // Warm it is 2ms, but the first read of a rarely-touched patch measured 3.2s on
    // production because the index pages come off disk — enough to trip the SSR fetch
    // timeout. Whether a patch exists never stops being true, so cache it for a day. That it
    // does not exist stops being true when its first game is stored: a day-long "no" taken
    // on patch day kept the new patch's page a 404 until the next day.
    await cacheRedis.set(cacheKey, exists ? '1' : '0', 'EX', exists ? 86400 : 300).catch(() => null)

    return exists
}

export async function getProbuildDetail(matchId: string): Promise<ProbuildDetailResult> {
    const match = await db.query.matchList.findFirst({
        where: eq(matchList.matchId, matchId),
    })

    if (!match) throw new NotFoundError('Not found')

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
            .where(and(eq(matchInfo.matchListId, match.id), sql`(${players.id} IS NULL OR ${players.deathdate} IS NULL)`)),
        db
            .select({
                teamId: teamMatchInfo.teamId,
                win: teamMatchInfo.win,
                baronKills: teamMatchInfo.baronKills,
                towerKills: teamMatchInfo.towerKills,
                dragonKills: teamMatchInfo.dragonKills,
                inhibitorKills: teamMatchInfo.inhibitorKills,
                riftHeraldKills: teamMatchInfo.riftHeraldKills,
                voidMonsterKills: teamMatchInfo.voidMonsterKills,
                ban1: teamMatchInfo.ban1,
                ban2: teamMatchInfo.ban2,
                ban3: teamMatchInfo.ban3,
                ban4: teamMatchInfo.ban4,
                ban5: teamMatchInfo.ban5,
            })
            .from(teamMatchInfo)
            .where(eq(teamMatchInfo.matchListId, match.id)),
    ])

    let timelineFailed = false
    const timelineMap = new Map<number, ProbuildTimeline>()

    if (allPlayers.length > 0) {
        try {
            const collection = getTimelineCollection()
            const matchInfoIds = allPlayers.map((p) => p.id)
            const timelineDocs = await collection
                .find({
                    match_info_id: { $in: matchInfoIds },
                })
                .toArray()

            for (const doc of timelineDocs) {
                timelineMap.set(doc.match_info_id, {
                    itemPurchases: doc.events.item_purchases.map((e) => ({ itemId: e.item_id, timestamp: e.timestamp })),
                    skillLevelUps: doc.events.skill_level_ups.map((e) => ({ skillSlot: e.skill_slot, timestamp: e.timestamp })),
                })
            }
        } catch (error) {
            timelineFailed = true
            log.error({ err: error, matchId }, `Timeline load failed for ${matchId}`)
        }
    }

    const posOrder: Record<string, number> = { top: 0, jungle: 1, middle: 2, bottom: 3, utility: 4 }

    const mapPlayer = (p: (typeof allPlayers)[0]) => ({
        ...p,
        timeline: timelineMap.get(p.id) ?? null,
    })

    const team100 = allPlayers
        .filter((p) => p.teamId === 100)
        .sort((a, b) => (posOrder[a.teamPosition?.toLowerCase() ?? ''] ?? 5) - (posOrder[b.teamPosition?.toLowerCase() ?? ''] ?? 5))
        .map(mapPlayer)

    const team200 = allPlayers
        .filter((p) => p.teamId === 200)
        .sort((a, b) => (posOrder[a.teamPosition?.toLowerCase() ?? ''] ?? 5) - (posOrder[b.teamPosition?.toLowerCase() ?? ''] ?? 5))
        .map(mapPlayer)

    const teamInfo100 = teamRows.find((t) => t.teamId === 100)
    const teamInfo200 = teamRows.find((t) => t.teamId === 200)

    return {
        timelineFailed,
        detail: {
            matchId: match.matchId,
            gameDurationMinutes: match.gameDurationMinutes,
            gameDurationSeconds: match.gameDurationSeconds,
            gameVersion: match.gameVersion,
            teams: [
                { teamId: 100, win: teamInfo100?.win, objectives: teamInfo100, players: team100 },
                { teamId: 200, win: teamInfo200?.win, objectives: teamInfo200, players: team200 },
            ],
        },
    }
}
