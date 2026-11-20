import { db } from '@prosbase/db'
import { summoners } from '@prosbase/db'
import { players, playerNationalities } from '@prosbase/db'
import { teams, teamLeagues } from '@prosbase/db'
import { leagues } from '@prosbase/db'

import { eq, and, isNotNull, inArray, desc, sql, type SQL, isNull } from 'drizzle-orm'
import { cacheRedis } from '../../redis.ts'
import { createHash } from 'crypto'
import { playerFilter } from '../../lib/search-filters.ts'
import { byRankThenLeaguePoints, summonerRankScore } from '../../lib/rank-score.ts'
import type { LeaderboardFilters, LeaderboardLeague, LeaderboardRow } from '@prosbase/shared'

interface LeaderboardSnapshotRow {
    rank: string | null
    leaguePoints: number | null
    wins: number | null
    losses: number | null
    peakedLp: number | null
    peakedRank: string | null
    region: string
    playerId: number
    rosterName: string | null
    playerSlug: string
    playerPhoto: string | null
    playerRole: string | null
    teamId: number | null
    teamName: string | null
    teamLogo: string | null
    teamSlug: string | null
    rankScore: number
}

interface LeaderboardResult {
    data: LeaderboardRow[]
    total: number
    version: string
    lastUpdated: Date | null
}

// Stable hash of the filter set (excludes pagination) — identifies a ranked snapshot.
function leaderboardFilterHash(filters: LeaderboardFilters): string {
    return createHash('sha1')
        .update(
            JSON.stringify({
                search: filters.search ?? '',
                regionCodes: [...(filters.regionCodes ?? [])].sort(),
                roles: [...(filters.roles ?? [])].sort(),
                hasTeam: filters.hasTeam ?? '',
                teamIds: [...(filters.teamIds ?? [])].sort(),
                countryCodes: [...(filters.countryCodes ?? [])].sort(),
                leagueIds: [...(filters.leagueIds ?? [])].sort(),
                women: filters.women ?? false,
            }),
        )
        .digest('hex')
        .slice(0, 16)
}

// Snapshots are per-request data, so they live on the evictable cache Redis, never on the
// noeviction one BullMQ needs. An eviction or an outage degrades to ranking from the database;
// the cache middleware, which reads the same Redis on every request, logs the outage.
function readSnapshot(key: string) {
    return cacheRedis.get(key).catch(() => null)
}

export async function getLeaderboard(filters: LeaderboardFilters): Promise<LeaderboardResult> {
    const limit = Number(filters.limit) || 50
    const offset = Number(filters.offset) || 0

    const conditions: SQL[] = [isNotNull(summoners.playerId), isNull(players.deathdate)]

    if (filters.search) {
        conditions.push(playerFilter(filters.search))
    }

    if (filters.regionCodes?.length) {
        conditions.push(inArray(summoners.region, filters.regionCodes))
    }

    if (filters.roles?.length) {
        conditions.push(
            inArray(
                sql`LOWER(${players.role})`,
                filters.roles.map((role) => role.toLowerCase()),
            ),
        )
    }

    if (filters.hasTeam === 'true') {
        conditions.push(isNotNull(players.teamId))
    } else if (filters.hasTeam === 'false') {
        conditions.push(isNull(players.teamId))
    }

    if (filters.teamIds?.length) {
        conditions.push(inArray(players.teamId, filters.teamIds))
    }

    if (filters.countryCodes?.length) {
        conditions.push(
            inArray(
                players.id,
                db
                    .select({ playerId: playerNationalities.playerId })
                    .from(playerNationalities)
                    .where(inArray(playerNationalities.countryCode, filters.countryCodes)),
            ),
        )
    }

    if (filters.leagueIds?.length) {
        conditions.push(
            inArray(
                players.teamId,
                db.select({ teamId: teamLeagues.teamId }).from(teamLeagues).where(inArray(teamLeagues.leagueId, filters.leagueIds)),
            ),
        )
    }

    if (filters.women) {
        conditions.push(eq(players.womenLeague, true))
    }

    const where = and(...conditions)

    // Versioned snapshot: all pages of one scroll session read the SAME ranked list
    // (pinned by `version`) so a mid-scroll reorder can't duplicate/skip players.
    const fh = leaderboardFilterHash(filters)
    const reqVersion = filters.version
    let rows: LeaderboardSnapshotRow[]
    let version: string

    // A free-text search would mint a snapshot per distinct string, and its result fits on
    // a page or two, so it is ranked per request instead.
    const snapshots = !filters.search

    const pinned = snapshots && reqVersion ? await readSnapshot(`lbsnap:${fh}:${reqVersion}`) : null
    if (pinned) {
        rows = JSON.parse(pinned) as LeaderboardSnapshotRow[]
        version = reqVersion!
    } else {
        const curVersion = snapshots ? await readSnapshot(`lbsnap:${fh}:cur`) : null
        const curSnap = curVersion ? await readSnapshot(`lbsnap:${fh}:${curVersion}`) : null
        if (curSnap && curVersion) {
            rows = JSON.parse(curSnap) as LeaderboardSnapshotRow[]
            version = curVersion
        } else {
            rows = await db
                .selectDistinctOn([summoners.playerId], {
                    rank: summoners.rank,
                    leaguePoints: summoners.leaguePoints,
                    wins: summoners.wins,
                    losses: summoners.losses,
                    peakedLp: summoners.peakedLp,
                    peakedRank: summoners.peakedRank,
                    region: summoners.region,
                    playerId: players.id,
                    rosterName: players.rosterName,
                    playerSlug: players.slug,
                    playerPhoto: players.photo,
                    playerRole: players.role,
                    teamId: teams.id,
                    teamName: teams.name,
                    teamLogo: teams.logo,
                    teamSlug: teams.slug,
                    rankScore: summonerRankScore,
                })
                .from(summoners)
                .innerJoin(players, eq(summoners.playerId, players.id))
                .leftJoin(teams, eq(players.teamId, teams.id))
                .where(where)
                .orderBy(summoners.playerId, desc(summonerRankScore), desc(summoners.leaguePoints))

            rows.sort(byRankThenLeaguePoints)

            version = String(Date.now())
            if (snapshots) {
                // Same as readSnapshot: without a snapshot the next page ranks from the database
                // again. An outage of this Redis is logged by the cache middleware.
                await cacheRedis
                    .set(`lbsnap:${fh}:${version}`, JSON.stringify(rows), 'EX', 180)
                    .then(() => cacheRedis.set(`lbsnap:${fh}:cur`, version, 'EX', 120))
                    .catch(() => null)
            }
        }
    }

    const total = rows.length
    const paged = rows.slice(offset, offset + limit)

    const playerIds = paged.map((r) => r.playerId)
    const [nationalitiesData, leaguesData] = await Promise.all([
        playerIds.length > 0
            ? db
                  .select({
                      playerId: playerNationalities.playerId,
                      code: playerNationalities.countryCode,
                  })
                  .from(playerNationalities)
                  .where(inArray(playerNationalities.playerId, playerIds))
            : [],
        (() => {
            const teamIds = paged.filter((r) => r.teamId !== null).map((r) => r.teamId!)
            if (teamIds.length === 0) return Promise.resolve([])
            return db
                .select({
                    teamId: teamLeagues.teamId,
                    leagueName: leagues.name,
                    leagueShortName: leagues.shortName,
                    leagueSlug: leagues.slug,
                })
                .from(teamLeagues)
                .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
                .where(inArray(teamLeagues.teamId, teamIds))
        })(),
    ])

    const natMap = new Map<number, Array<{ code: string }>>()
    for (const n of nationalitiesData) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push({ code: n.code })
        natMap.set(n.playerId, arr)
    }

    const leagueMap = new Map<number, LeaderboardLeague[]>()
    for (const l of leaguesData) {
        const arr = leagueMap.get(l.teamId) ?? []
        arr.push({ name: l.leagueName, shortName: l.leagueShortName, slug: l.leagueSlug })
        leagueMap.set(l.teamId, arr)
    }

    const data = paged.map((row) => ({
        rank: row.rank,
        leaguePoints: row.leaguePoints,
        wins: row.wins,
        losses: row.losses,
        peakedLp: row.peakedLp,
        peakedRank: row.peakedRank,
        region: { code: row.region },
        player: {
            id: row.playerId,
            rosterName: row.rosterName,
            slug: row.playerSlug,
            photo: row.playerPhoto,
            role: row.playerRole,
            nationalities: natMap.get(row.playerId) ?? [],
            team: row.teamId
                ? {
                      name: row.teamName!,
                      logo: row.teamLogo,
                      slug: row.teamSlug!,
                      leagues: leagueMap.get(row.teamId) ?? [],
                  }
                : null,
        },
    }))

    return { data, total, version, lastUpdated: await getProAccountsLastUpdated() }
}

// Deliberately unfiltered: the question a freshness label answers is "how current is
// this data", not "how current is this slice of it".
//
// Reading the column via ORDER BY rather than max() is what makes this return a Date:
// drizzle only converts values it can tie to a column, so a raw max() comes back as a
// string. It also lets the summoners(updated_at) index serve the whole thing.
async function getProAccountsLastUpdated(): Promise<Date | null> {
    const [row] = await db
        .select({ updatedAt: summoners.updatedAt })
        .from(summoners)
        .where(isNotNull(summoners.playerId))
        .orderBy(desc(summoners.updatedAt))
        .limit(1)

    return row?.updatedAt ?? null
}
