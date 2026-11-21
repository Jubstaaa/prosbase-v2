import { db, leagues, loadNationalities, playerNationalities, players, summoners, teamLeagues, teams, type Nationality } from '@prosbase/db'
import { eq, and, isNotNull, inArray, desc, sql, type SQL, isNull } from 'drizzle-orm'
import { cacheRedis } from '../../redis.ts'
import { createHash } from 'crypto'
import { playerFilter } from '../../lib/search-filters.ts'
import { byRankThenLeaguePoints, summonerRankScore } from '../../lib/rank-score.ts'
import type { LeaderboardLeague, LeaderboardRow } from '@prosbase/shared'

export interface LeaderboardFilters {
    search?: string
    regionCodes: string[]
    roles: string[]
    hasTeam?: boolean
    leagueIds: number[]
    countryCodes: string[]
    teamIds: number[]
    women: boolean
    version?: string
    limit: number
    offset: number
}

interface RankedRow {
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

interface RankedList {
    rows: RankedRow[]
    version: string
}

interface LeaderboardResult {
    data: LeaderboardRow[]
    total: number
    version: string
    lastUpdated: Date | null
}

// A scroll session reads several pages of one snapshot, so a snapshot outlives the
// "current" pointer: a pointer handed out just before it expires still finds its rows.
const SNAPSHOT_TTL_SECONDS = 180
const CURRENT_POINTER_TTL_SECONDS = 120

export async function getLeaderboard(filters: LeaderboardFilters): Promise<LeaderboardResult> {
    const { rows, version } = await loadRankedRows(filters)
    const page = rows.slice(filters.offset, filters.offset + filters.limit)
    const [entries, lastUpdated] = await Promise.all([hydrateEntries(page), getProAccountsLastUpdated()])
    return { data: entries, total: rows.length, version, lastUpdated }
}

function buildLeaderboardWhere(filters: LeaderboardFilters): SQL | undefined {
    const conditions: SQL[] = [isNotNull(summoners.playerId), isNull(players.deathdate)]

    if (filters.search) conditions.push(playerFilter(filters.search))
    if (filters.regionCodes.length) conditions.push(inArray(summoners.region, filters.regionCodes))
    if (filters.roles.length) {
        conditions.push(
            inArray(
                sql`LOWER(${players.role})`,
                filters.roles.map((role) => role.toLowerCase()),
            ),
        )
    }
    if (filters.hasTeam !== undefined) {
        conditions.push(filters.hasTeam ? isNotNull(players.teamId) : isNull(players.teamId))
    }
    if (filters.teamIds.length) conditions.push(inArray(players.teamId, filters.teamIds))
    if (filters.countryCodes.length) {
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
    if (filters.leagueIds.length) {
        conditions.push(
            inArray(
                players.teamId,
                db.select({ teamId: teamLeagues.teamId }).from(teamLeagues).where(inArray(teamLeagues.leagueId, filters.leagueIds)),
            ),
        )
    }
    if (filters.women) conditions.push(eq(players.womenLeague, true))

    return and(...conditions)
}

// Versioned snapshot: all pages of one scroll session read the SAME ranked list (pinned
// by `version`) so a mid-scroll reorder can't duplicate or skip players. This is the only
// place that knows the `lbsnap:` keys.
async function loadRankedRows(filters: LeaderboardFilters): Promise<RankedList> {
    // A free-text search would mint a snapshot per distinct string, and its result fits on
    // a page or two, so it is ranked per request instead.
    if (filters.search) return { rows: await rankFromDatabase(filters), version: String(Date.now()) }

    const filterHash = leaderboardFilterHash(filters)
    const snapshotKey = (version: string) => `lbsnap:${filterHash}:${version}`
    const currentKey = `lbsnap:${filterHash}:cur`

    const pinned = filters.version ? await readSnapshot(snapshotKey(filters.version)) : null
    if (pinned && filters.version) return { rows: JSON.parse(pinned) as RankedRow[], version: filters.version }

    const currentVersion = await readSnapshot(currentKey)
    const current = currentVersion ? await readSnapshot(snapshotKey(currentVersion)) : null
    if (current && currentVersion) return { rows: JSON.parse(current) as RankedRow[], version: currentVersion }

    const rows = await rankFromDatabase(filters)
    const version = String(Date.now())
    // Same as readSnapshot: without a snapshot the next page ranks from the database again.
    // An outage of this Redis is logged by the cache middleware.
    await cacheRedis
        .set(snapshotKey(version), JSON.stringify(rows), 'EX', SNAPSHOT_TTL_SECONDS)
        .then(() => cacheRedis.set(currentKey, version, 'EX', CURRENT_POINTER_TTL_SECONDS))
        .catch(() => null)
    return { rows, version }
}

// Stable hash of the filter set (excludes pagination): identifies a ranked snapshot.
function leaderboardFilterHash(filters: LeaderboardFilters): string {
    return createHash('sha1')
        .update(
            JSON.stringify({
                search: filters.search ?? '',
                regionCodes: filters.regionCodes.toSorted(),
                roles: filters.roles.toSorted(),
                hasTeam: filters.hasTeam ?? null,
                teamIds: filters.teamIds.toSorted(),
                countryCodes: filters.countryCodes.toSorted(),
                leagueIds: filters.leagueIds.toSorted(),
                women: filters.women,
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

async function rankFromDatabase(filters: LeaderboardFilters): Promise<RankedRow[]> {
    const rows = await db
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
        .where(buildLeaderboardWhere(filters))
        .orderBy(summoners.playerId, desc(summonerRankScore), desc(summoners.leaguePoints))

    return rows.sort(byRankThenLeaguePoints)
}

async function hydrateEntries(page: RankedRow[]): Promise<LeaderboardRow[]> {
    const teamIds = page.flatMap((row) => (row.teamId === null ? [] : [row.teamId]))
    const [nationalities, leaguesByTeam] = await Promise.all([
        loadNationalities(
            db,
            page.map((row) => row.playerId),
        ),
        loadTeamLeagues(teamIds),
    ])
    return page.map((row) => toLeaderboardRow(row, nationalities, leaguesByTeam))
}

async function loadTeamLeagues(teamIds: number[]): Promise<Map<number, LeaderboardLeague[]>> {
    if (teamIds.length === 0) return new Map()
    const rows = await db
        .select({
            teamId: teamLeagues.teamId,
            leagueName: leagues.name,
            leagueShortName: leagues.shortName,
            leagueSlug: leagues.slug,
        })
        .from(teamLeagues)
        .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
        .where(inArray(teamLeagues.teamId, teamIds))

    return new Map(
        Array.from(
            Map.groupBy(rows, (row) => row.teamId),
            ([teamId, list]) => [teamId, list.map((l) => ({ name: l.leagueName, shortName: l.leagueShortName, slug: l.leagueSlug }))],
        ),
    )
}

function toLeaderboardRow(
    row: RankedRow,
    nationalities: Map<number, Nationality[]>,
    leaguesByTeam: Map<number, LeaderboardLeague[]>,
): LeaderboardRow {
    return {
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
            nationalities: nationalities.get(row.playerId) ?? [],
            team: row.teamId
                ? {
                      name: row.teamName!,
                      logo: row.teamLogo,
                      slug: row.teamSlug!,
                      leagues: leaguesByTeam.get(row.teamId) ?? [],
                  }
                : null,
        },
    }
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
