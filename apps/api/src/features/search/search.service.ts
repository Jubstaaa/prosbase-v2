import type {
    SearchChampionResult,
    SearchLeagueResult,
    SearchPlayerResult,
    SearchResults,
    SearchSummonerResult,
    SearchTeamResult,
} from '@prosbase/shared'
import { db, leagues, playerNationalities, players, summoners, summonerNameChangeLogs, teams } from '@prosbase/db'
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { filterChampions, getChampionList } from '../../lib/champions.ts'
import { prefixPattern } from '../../lib/like-pattern.ts'
import { parseRiotId } from '../../lib/search-filters.ts'
import { matches, playerMatches, playerRelevance, relevance } from '../../lib/fuzzy-search.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('search')

export const MIN_QUERY_LENGTH = 2
const RESULT_LIMIT = 8
async function searchPlayers(query: string): Promise<SearchPlayerResult[]> {
    const rows = await db
        .select({
            id: players.id,
            slug: players.slug,
            rosterName: players.rosterName,
            realName: players.realName,
            role: players.role,
            photo: players.photo,
            isRetired: players.isRetired,
            teamName: teams.name,
            teamSlug: teams.slug,
            teamLogo: teams.logo,
        })
        .from(players)
        .leftJoin(teams, and(eq(players.teamId, teams.id), eq(teams.isDisbanded, false)))
        .where(and(isNull(players.deathdate), playerMatches(query)))
        .orderBy(...playerRelevance(query))
        .limit(RESULT_LIMIT)

    if (rows.length === 0) return []

    const nationalities = await db
        .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
        .from(playerNationalities)
        .where(
            inArray(
                playerNationalities.playerId,
                rows.map((row) => row.id),
            ),
        )

    const nationalityMap = new Map<number, { code: string }[]>()
    for (const row of nationalities) {
        const list = nationalityMap.get(row.playerId) ?? []
        list.push({ code: row.code })
        nationalityMap.set(row.playerId, list)
    }

    return rows.map(({ teamName, teamSlug, teamLogo, ...player }) => ({
        ...player,
        team: teamName && teamSlug ? { name: teamName, slug: teamSlug, logo: teamLogo } : null,
        nationalities: nationalityMap.get(player.id) ?? [],
    }))
}

async function searchTeams(query: string): Promise<SearchTeamResult[]> {
    return db
        .select({
            id: teams.id,
            slug: teams.slug,
            name: teams.name,
            shortName: teams.shortName,
            logo: teams.logo,
            regionCode: teams.regionCode,
        })
        .from(teams)
        .where(and(eq(teams.isDisbanded, false), or(matches(teams.name, query), matches(teams.shortName, query))))
        .orderBy(
            // Short names are typed as exact abbreviations (T1, G2), so an exact
            // short-name hit should win outright.
            sql`(lower(coalesce(${teams.shortName}, '')) = lower(${query})) desc`,
            ...relevance(teams.name, query),
        )
        .limit(RESULT_LIMIT)
}

async function searchLeagues(query: string): Promise<SearchLeagueResult[]> {
    return db
        .select({
            id: leagues.id,
            slug: leagues.slug,
            name: leagues.name,
            shortName: leagues.shortName,
            regionCode: leagues.regionCode,
        })
        .from(leagues)
        .where(or(matches(leagues.name, query), matches(leagues.shortName, query)))
        .orderBy(sql`(lower(coalesce(${leagues.shortName}, '')) = lower(${query})) desc`, ...relevance(leagues.name, query))
        .limit(RESULT_LIMIT)
}

async function searchSummoners(query: string): Promise<SearchSummonerResult[]> {
    const { name, tagLine } = parseRiotId(query)
    if (name.length < MIN_QUERY_LENGTH) return []

    const nameCondition = tagLine
        ? and(matches(summoners.gameName, name), sql`${summoners.tagLine} ILIKE ${prefixPattern(tagLine)}`)
        : matches(summoners.gameName, name)

    const columns = {
        id: summoners.id,
        gameName: summoners.gameName,
        tagLine: summoners.tagLine,
        region: summoners.region,
        rank: summoners.rank,
        leaguePoints: summoners.leaguePoints,
        profileIcon: summoners.profileIcon,
        playerSlug: players.slug,
        playerRosterName: players.rosterName,
        playerPhoto: players.photo,
    }

    // Two passes: current Riot IDs, then IDs the account used to have. Roster name history
    // is not stored anywhere, but summoner renames are logged, so an abandoned Riot ID
    // still leads to the right account.
    const [current, renamed] = await Promise.all([
        db
            .select(columns)
            .from(summoners)
            .leftJoin(players, and(eq(summoners.playerId, players.id), isNull(players.deathdate)))
            .where(nameCondition)
            .orderBy(
                sql`(lower(${summoners.gameName}) = lower(${name})) desc`,
                sql`(${summoners.gameName} ILIKE ${prefixPattern(name)}) desc`,
                sql`(${summoners.playerId} is not null) desc`,
                sql`similarity(${summoners.gameName}, ${name}) desc`,
            )
            .limit(RESULT_LIMIT),
        db
            .selectDistinctOn([summoners.id], { ...columns, previousName: summonerNameChangeLogs.oldGameName })
            .from(summonerNameChangeLogs)
            .innerJoin(summoners, eq(summonerNameChangeLogs.summonerId, summoners.id))
            .leftJoin(players, and(eq(summoners.playerId, players.id), isNull(players.deathdate)))
            .where(sql`${summonerNameChangeLogs.oldGameName} ILIKE ${prefixPattern(name)}`)
            .orderBy(summoners.id, sql`${summonerNameChangeLogs.createdAt} desc`)
            .limit(RESULT_LIMIT),
    ])

    const toResult = (row: (typeof current)[number] & { previousName?: string }): SearchSummonerResult => ({
        id: row.id,
        gameName: row.gameName,
        tagLine: row.tagLine,
        region: row.region,
        rank: row.rank,
        leaguePoints: row.leaguePoints,
        profileIcon: row.profileIcon,
        previousName: row.previousName ?? null,
        player: row.playerSlug ? { slug: row.playerSlug, rosterName: row.playerRosterName, photo: row.playerPhoto } : null,
    })

    // Three tiers, because a former-name hit means someone deliberately typed a name that
    // is no longer in use — it must outrank fuzzy noise on current names. Merging current
    // hits first regardless let 8 loose trigram matches bury the rename hit entirely.
    const startsWithQuery = (row: { gameName: string }) => row.gameName.toLowerCase().startsWith(name.toLowerCase())

    const merged = new Map<string, SearchSummonerResult>()
    for (const row of current) {
        if (startsWithQuery(row)) merged.set(row.id, toResult(row))
    }
    for (const row of renamed) {
        if (!merged.has(row.id)) merged.set(row.id, toResult(row))
    }
    for (const row of current) {
        if (!merged.has(row.id)) merged.set(row.id, toResult(row))
    }

    return [...merged.values()].slice(0, RESULT_LIMIT)
}

// Champions live in ddragon, not the database, so they are filtered in memory
// from the shared 24h champion cache.
async function searchChampions(query: string): Promise<SearchChampionResult[]> {
    return filterChampions(await getChampionList(), query, RESULT_LIMIT)
}

export async function search(rawQuery: string): Promise<SearchResults> {
    const query = rawQuery.trim()
    if (query.length < MIN_QUERY_LENGTH) {
        return { players: [], teams: [], leagues: [], champions: [], summoners: [] }
    }

    const [playerResults, teamResults, leagueResults, championResults, summonerResults] = await Promise.all([
        searchPlayers(query),
        searchTeams(query),
        searchLeagues(query),
        // ddragon is a third party; a fetch failure must not take the whole search down.
        searchChampions(query).catch((error: unknown): SearchChampionResult[] => {
            log.warn({ err: error }, 'Champion list unavailable, searching without champions')
            return []
        }),
        searchSummoners(query),
    ])

    return {
        players: playerResults,
        teams: teamResults,
        leagues: leagueResults,
        champions: championResults,
        summoners: summonerResults,
    }
}
