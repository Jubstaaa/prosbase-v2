import type {
    SearchChampionResult,
    SearchLeagueResult,
    SearchPlayerResult,
    SearchResults,
    SearchSummonerResult,
    SearchTeamResult,
} from '@prosbase/shared/api'

import {
    db,
    leagues,
    loadNationalities,
    players,
    summonerNameChangeLogs,
    summoners,
    teams,
} from '@prosbase/db'
import { and, eq, isNull, or, sql } from 'drizzle-orm'

import { filterChampions, getChampionList } from '../../domain/champions.ts'
import { prefixPattern } from '../../lib/sql/like-pattern.ts'
import { parseRiotId } from '../../lib/sql/search-filters.ts'
import {
    matches,
    playerMatches,
    playerRelevance,
    relevance,
    summonerMatches,
} from '../../lib/sql/trigram.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('search')

export const MIN_QUERY_LENGTH = 2
const RESULT_LIMIT = 8
export async function search(rawQuery: string): Promise<SearchResults> {
    const query = rawQuery.trim()
    if (query.length < MIN_QUERY_LENGTH) {
        return {
            champions: [],
            leagues: [],
            players: [],
            summoners: [],
            teams: [],
        }
    }

    const [
        playerResults,
        teamResults,
        leagueResults,
        championResults,
        summonerResults,
    ] = await Promise.all([
        searchPlayers(query),
        searchTeams(query),
        searchLeagues(query),

        searchChampions(query).catch(
            (error: unknown): SearchChampionResult[] => {
                log.warn(
                    { err: error },
                    'Champion list unavailable, searching without champions'
                )
                return []
            }
        ),
        searchSummoners(query),
    ])

    return {
        champions: championResults,
        leagues: leagueResults,
        players: playerResults,
        summoners: summonerResults,
        teams: teamResults,
    }
}

async function searchChampions(query: string): Promise<SearchChampionResult[]> {
    return filterChampions(await getChampionList(), query, RESULT_LIMIT)
}

async function searchLeagues(query: string): Promise<SearchLeagueResult[]> {
    return db
        .select({
            id: leagues.id,
            name: leagues.name,
            regionCode: leagues.regionCode,
            shortName: leagues.shortName,
            slug: leagues.slug,
        })
        .from(leagues)
        .where(
            or(matches(leagues.name, query), matches(leagues.shortName, query))
        )
        .orderBy(
            sql`(lower(coalesce(${leagues.shortName}, '')) = lower(${query})) desc`,
            ...relevance(leagues.name, query)
        )
        .limit(RESULT_LIMIT)
}

async function searchPlayers(query: string): Promise<SearchPlayerResult[]> {
    const rows = await db
        .select({
            id: players.id,
            isRetired: players.isRetired,
            photo: players.photo,
            realName: players.realName,
            role: players.role,
            rosterName: players.rosterName,
            slug: players.slug,
            teamLogo: teams.logo,
            teamName: teams.name,
            teamSlug: teams.slug,
        })
        .from(players)
        .leftJoin(
            teams,
            and(eq(players.teamId, teams.id), eq(teams.isDisbanded, false))
        )
        .where(and(isNull(players.deathdate), playerMatches(query)))
        .orderBy(...playerRelevance(query))
        .limit(RESULT_LIMIT)

    if (rows.length === 0) return []

    const nationalityMap = await loadNationalities(
        db,
        rows.map(row => row.id)
    )

    return rows.map(({ teamLogo, teamName, teamSlug, ...player }) => ({
        ...player,
        nationalities: nationalityMap.get(player.id) ?? [],
        team:
            teamName && teamSlug
                ? { logo: teamLogo, name: teamName, slug: teamSlug }
                : null,
    }))
}

async function searchSummoners(query: string): Promise<SearchSummonerResult[]> {
    const { name, tagLine } = parseRiotId(query)
    if (name.length < MIN_QUERY_LENGTH) return []

    const nameCondition = summonerMatches(name, tagLine)

    const columns = {
        gameName: summoners.gameName,
        id: summoners.id,
        leaguePoints: summoners.leaguePoints,
        playerPhoto: players.photo,
        playerRosterName: players.rosterName,
        playerSlug: players.slug,
        profileIcon: summoners.profileIcon,
        rank: summoners.rank,
        region: summoners.region,
        tagLine: summoners.tagLine,
    }

    const [current, renamed] = await Promise.all([
        db
            .select(columns)
            .from(summoners)
            .leftJoin(
                players,
                and(
                    eq(summoners.playerId, players.id),
                    isNull(players.deathdate)
                )
            )
            .where(nameCondition)
            .orderBy(
                sql`(lower(${summoners.gameName}) = lower(${name})) desc`,
                sql`(${summoners.gameName} ILIKE ${prefixPattern(name)}) desc`,
                sql`(${summoners.playerId} is not null) desc`,
                sql`similarity(${summoners.gameName}, ${name}) desc`
            )
            .limit(RESULT_LIMIT),
        db
            .selectDistinctOn([summoners.id], {
                ...columns,
                previousName: summonerNameChangeLogs.oldGameName,
            })
            .from(summonerNameChangeLogs)
            .innerJoin(
                summoners,
                eq(summonerNameChangeLogs.summonerId, summoners.id)
            )
            .leftJoin(
                players,
                and(
                    eq(summoners.playerId, players.id),
                    isNull(players.deathdate)
                )
            )
            .where(
                sql`${summonerNameChangeLogs.oldGameName} ILIKE ${prefixPattern(name)}`
            )
            .orderBy(
                summoners.id,
                sql`${summonerNameChangeLogs.createdAt} desc`
            )
            .limit(RESULT_LIMIT),
    ])

    const toResult = (
        row: (typeof current)[number] & { previousName?: string }
    ): SearchSummonerResult => ({
        gameName: row.gameName,
        id: row.id,
        leaguePoints: row.leaguePoints,
        player: row.playerSlug
            ? {
                  photo: row.playerPhoto,
                  rosterName: row.playerRosterName,
                  slug: row.playerSlug,
              }
            : null,
        previousName: row.previousName ?? null,
        profileIcon: row.profileIcon,
        rank: row.rank,
        region: row.region,
        tagLine: row.tagLine,
    })

    const startsWithQuery = (row: { gameName: string }) =>
        row.gameName.toLowerCase().startsWith(name.toLowerCase())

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

async function searchTeams(query: string): Promise<SearchTeamResult[]> {
    return db
        .select({
            id: teams.id,
            logo: teams.logo,
            name: teams.name,
            regionCode: teams.regionCode,
            shortName: teams.shortName,
            slug: teams.slug,
        })
        .from(teams)
        .where(
            and(
                eq(teams.isDisbanded, false),
                or(matches(teams.name, query), matches(teams.shortName, query))
            )
        )
        .orderBy(
            sql`(lower(coalesce(${teams.shortName}, '')) = lower(${query})) desc`,
            ...relevance(teams.name, query)
        )
        .limit(RESULT_LIMIT)
}
