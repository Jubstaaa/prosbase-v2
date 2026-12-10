import type { LeaderboardLeague, LeaderboardRow } from '@prosbase/shared/player'

import {
    db,
    leagues,
    loadNationalities,
    type Nationality,
    playerNationalities,
    players,
    summoners,
    teamLeagues,
    teams,
} from '@prosbase/db'
import {
    and,
    desc,
    eq,
    inArray,
    isNotNull,
    isNull,
    sql,
    type SQL,
} from 'drizzle-orm'
import { createHash } from 'node:crypto'

import {
    byRankThenLeaguePoints,
    summonerRankScore,
} from '@/domain/rank-score.ts'
import { playerFilter } from '@/lib/sql/search-filters.ts'
import { cacheRedis } from '@/redis.ts'

export interface LeaderboardFilters {
    countryCodes: string[]
    hasTeam?: boolean | undefined
    leagueIds: number[]
    limit: number
    offset: number
    regionCodes: string[]
    roles: string[]
    search?: string | undefined
    teamIds: number[]
    version?: string | undefined
    women: boolean
}

interface LeaderboardResult {
    data: LeaderboardRow[]
    lastUpdated: Date | null
    total: number
    version: string
}

interface RankedList {
    rows: RankedRow[]
    version: string
}

interface RankedRow {
    leaguePoints: null | number
    losses: null | number
    peakedLp: null | number
    peakedRank: null | string
    playerId: number
    playerPhoto: null | string
    playerRole: null | string
    playerSlug: string
    rank: null | string
    rankScore: number
    region: string
    rosterName: null | string
    teamId: null | number
    teamLogo: null | string
    teamName: null | string
    teamSlug: null | string
    wins: null | number
}

const SNAPSHOT_TTL_SECONDS = 180
const CURRENT_POINTER_TTL_SECONDS = 120

export async function getLeaderboard(
    filters: LeaderboardFilters
): Promise<LeaderboardResult> {
    const { rows, version } = await loadRankedRows(filters)
    const page = rows.slice(filters.offset, filters.offset + filters.limit)
    const [entries, lastUpdated] = await Promise.all([
        hydrateEntries(page),
        getProAccountsLastUpdated(),
    ])
    return { data: entries, lastUpdated, total: rows.length, version }
}

function buildLeaderboardWhere(filters: LeaderboardFilters): SQL | undefined {
    const conditions: SQL[] = [
        isNotNull(summoners.playerId),
        isNull(players.deathdate),
    ]

    if (filters.search) conditions.push(playerFilter(filters.search))
    if (filters.regionCodes.length)
        conditions.push(inArray(summoners.region, filters.regionCodes))
    if (filters.roles.length) {
        conditions.push(
            inArray(
                sql`LOWER(${players.role})`,
                filters.roles.map(role => role.toLowerCase())
            )
        )
    }
    if (filters.hasTeam !== undefined) {
        conditions.push(
            filters.hasTeam ? isNotNull(players.teamId) : isNull(players.teamId)
        )
    }
    if (filters.teamIds.length)
        conditions.push(inArray(players.teamId, filters.teamIds))
    if (filters.countryCodes.length) {
        conditions.push(
            inArray(
                players.id,
                db
                    .select({ playerId: playerNationalities.playerId })
                    .from(playerNationalities)
                    .where(
                        inArray(
                            playerNationalities.countryCode,
                            filters.countryCodes
                        )
                    )
            )
        )
    }
    if (filters.leagueIds.length) {
        conditions.push(
            inArray(
                players.teamId,
                db
                    .select({ teamId: teamLeagues.teamId })
                    .from(teamLeagues)
                    .where(inArray(teamLeagues.leagueId, filters.leagueIds))
            )
        )
    }
    if (filters.women) conditions.push(eq(players.womenLeague, true))

    return and(...conditions)
}

async function getProAccountsLastUpdated(): Promise<Date | null> {
    const [row] = await db
        .select({ updatedAt: summoners.updatedAt })
        .from(summoners)
        .where(isNotNull(summoners.playerId))
        .orderBy(desc(summoners.updatedAt))
        .limit(1)

    return row?.updatedAt ?? null
}

async function hydrateEntries(page: RankedRow[]): Promise<LeaderboardRow[]> {
    const teamIds = page.flatMap(row =>
        row.teamId === null ? [] : [row.teamId]
    )
    const [nationalities, leaguesByTeam] = await Promise.all([
        loadNationalities(
            db,
            page.map(row => row.playerId)
        ),
        loadTeamLeagues(teamIds),
    ])
    return page.map(row => toLeaderboardRow(row, nationalities, leaguesByTeam))
}

function leaderboardFilterHash(filters: LeaderboardFilters): string {
    return createHash('sha1')
        .update(
            JSON.stringify({
                countryCodes: filters.countryCodes.toSorted(),
                hasTeam: filters.hasTeam ?? null,
                leagueIds: filters.leagueIds.toSorted(),
                regionCodes: filters.regionCodes.toSorted(),
                roles: filters.roles.toSorted(),
                search: filters.search ?? '',
                teamIds: filters.teamIds.toSorted(),
                women: filters.women,
            })
        )
        .digest('hex')
        .slice(0, 16)
}

async function loadRankedRows(
    filters: LeaderboardFilters
): Promise<RankedList> {
    if (filters.search)
        return {
            rows: await rankFromDatabase(filters),
            version: String(Date.now()),
        }

    const filterHash = leaderboardFilterHash(filters)
    const snapshotKey = (version: string) => `lbsnap:${filterHash}:${version}`
    const currentKey = `lbsnap:${filterHash}:cur`

    const pinned = filters.version
        ? await readSnapshot(snapshotKey(filters.version))
        : null
    if (pinned && filters.version)
        return {
            rows: JSON.parse(pinned) as RankedRow[],
            version: filters.version,
        }

    const currentVersion = await readSnapshot(currentKey)
    const current = currentVersion
        ? await readSnapshot(snapshotKey(currentVersion))
        : null
    if (current && currentVersion)
        return {
            rows: JSON.parse(current) as RankedRow[],
            version: currentVersion,
        }

    const rows = await rankFromDatabase(filters)
    const version = String(Date.now())

    await cacheRedis
        .set(
            snapshotKey(version),
            JSON.stringify(rows),
            'EX',
            SNAPSHOT_TTL_SECONDS
        )
        .then(() =>
            cacheRedis.set(
                currentKey,
                version,
                'EX',
                CURRENT_POINTER_TTL_SECONDS
            )
        )
        .catch(() => null)
    return { rows, version }
}

async function loadTeamLeagues(
    teamIds: number[]
): Promise<Map<number, LeaderboardLeague[]>> {
    if (teamIds.length === 0) return new Map()
    const rows = await db
        .select({
            leagueName: leagues.name,
            leagueShortName: leagues.shortName,
            leagueSlug: leagues.slug,
            teamId: teamLeagues.teamId,
        })
        .from(teamLeagues)
        .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
        .where(inArray(teamLeagues.teamId, teamIds))

    return new Map(
        Array.from(
            Map.groupBy(rows, row => row.teamId),
            ([teamId, list]) => [
                teamId,
                list.map(l => ({
                    name: l.leagueName,
                    shortName: l.leagueShortName,
                    slug: l.leagueSlug,
                })),
            ]
        )
    )
}

async function rankFromDatabase(
    filters: LeaderboardFilters
): Promise<RankedRow[]> {
    const rows = await db
        .selectDistinctOn([summoners.playerId], {
            leaguePoints: summoners.leaguePoints,
            losses: summoners.losses,
            peakedLp: summoners.peakedLp,
            peakedRank: summoners.peakedRank,
            playerId: players.id,
            playerPhoto: players.photo,
            playerRole: players.role,
            playerSlug: players.slug,
            rank: summoners.rank,
            rankScore: summonerRankScore,
            region: summoners.region,
            rosterName: players.rosterName,
            teamId: teams.id,
            teamLogo: teams.logo,
            teamName: teams.name,
            teamSlug: teams.slug,
            wins: summoners.wins,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .leftJoin(
            teams,
            and(eq(players.teamId, teams.id), eq(teams.isDisbanded, false))
        )
        .where(buildLeaderboardWhere(filters))
        .orderBy(
            summoners.playerId,
            desc(summonerRankScore),
            desc(summoners.leaguePoints)
        )

    return rows.sort(byRankThenLeaguePoints)
}

function readSnapshot(key: string) {
    return cacheRedis.get(key).catch(() => null)
}

function toLeaderboardRow(
    row: RankedRow,
    nationalities: Map<number, Nationality[]>,
    leaguesByTeam: Map<number, LeaderboardLeague[]>
): LeaderboardRow {
    return {
        leaguePoints: row.leaguePoints,
        losses: row.losses,
        peakedLp: row.peakedLp,
        peakedRank: row.peakedRank,
        player: {
            id: row.playerId,
            nationalities: nationalities.get(row.playerId) ?? [],
            photo: row.playerPhoto,
            role: row.playerRole,
            rosterName: row.rosterName,
            slug: row.playerSlug,
            team:
                row.teamId && row.teamName !== null && row.teamSlug !== null
                    ? {
                          leagues: leaguesByTeam.get(row.teamId) ?? [],
                          logo: row.teamLogo,
                          name: row.teamName,
                          slug: row.teamSlug,
                      }
                    : null,
        },
        rank: row.rank,
        region: { code: row.region },
        wins: row.wins,
    }
}
