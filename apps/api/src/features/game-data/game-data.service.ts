import {
    db,
    leagues,
    loadNationalities,
    playerNationalities,
    players,
    seasons,
    splits,
    summoners,
    teamLeagues,
    teams,
    teamSocialLinks,
} from '@prosbase/db'
import { RANKS, SUMMONER_REGIONS } from '@prosbase/shared/constants'
import {
    and,
    asc,
    count,
    desc,
    eq,
    inArray,
    isNull,
    sql,
    type SQL,
} from 'drizzle-orm'

import {
    byRankThenLeaguePoints,
    summonerRankScore,
} from '../../domain/rank-score.ts'
import { NotFoundError } from '../../lib/errors.ts'
import { leagueFilter, teamFilter } from '../../lib/sql/search-filters.ts'

interface ListFilters {
    limit: number
    offset: number
    search?: string | undefined
}

interface TeamListFilters extends ListFilters {
    league?: string | undefined
}

export async function findLeagueBySlug(slug: string) {
    const [league] = await db
        .select()
        .from(leagues)
        .where(eq(leagues.slug, slug))
        .limit(1)

    if (!league) return null

    const leagueTeams = await db
        .select({
            id: teams.id,
            logo: teams.logo,
            name: teams.name,
            regionCode: teams.regionCode,
            shortName: teams.shortName,
            slug: teams.slug,
        })
        .from(teamLeagues)
        .innerJoin(teams, eq(teamLeagues.teamId, teams.id))
        .where(
            and(
                eq(teamLeagues.leagueId, league.id),
                eq(teams.isDisbanded, false)
            )
        )
        .orderBy(asc(teams.name))

    const topPlayerRows = await db
        .selectDistinctOn([players.id], {
            leaguePoints: summoners.leaguePoints,
            losses: summoners.losses,
            photo: players.photo,
            playerId: players.id,
            rank: summoners.rank,
            rankScore: summonerRankScore,
            region: summoners.region,
            role: players.role,
            rosterName: players.rosterName,
            slug: players.slug,
            teamId: teams.id,
            teamLogo: teams.logo,
            teamName: teams.name,
            teamSlug: teams.slug,
            wins: summoners.wins,
        })
        .from(teamLeagues)
        .innerJoin(teams, eq(teamLeagues.teamId, teams.id))
        .innerJoin(players, eq(players.teamId, teams.id))
        .innerJoin(summoners, eq(summoners.playerId, players.id))
        .where(
            and(
                eq(teamLeagues.leagueId, league.id),
                eq(teams.isDisbanded, false),
                isNull(players.deathdate)
            )
        )
        .orderBy(
            players.id,
            desc(summonerRankScore),
            desc(summoners.leaguePoints)
        )

    topPlayerRows.sort(byRankThenLeaguePoints)

    const topThreeRows = topPlayerRows.slice(0, 3)
    const topPlayerIds = topThreeRows.map(row => row.playerId)
    const nationalityMap = await loadNationalities(db, topPlayerIds)

    return {
        ...league,
        teams: leagueTeams,
        topPlayers: topThreeRows.map(row => ({
            leaguePoints: row.leaguePoints,
            losses: row.losses,
            player: {
                id: row.playerId,
                nationalities: nationalityMap.get(row.playerId) ?? [],
                photo: row.photo,
                role: row.role,
                rosterName: row.rosterName,
                slug: row.slug,
                team: row.teamId
                    ? {
                          id: row.teamId,
                          logo: row.teamLogo,
                          name: row.teamName,
                          slug: row.teamSlug,
                      }
                    : null,
            },
            rank: row.rank,
            region: { code: row.region },
            wins: row.wins,
        })),
    }
}

export async function findTeamBySlug(slug: string) {
    const [team] = await db
        .select()
        .from(teams)
        .where(and(eq(teams.slug, slug), eq(teams.isDisbanded, false)))
        .limit(1)

    if (!team) return null

    const [teamPlayers, teamLeagueData, socialLinks] = await Promise.all([
        db
            .select({
                id: players.id,
                photo: players.photo,
                realName: players.realName,
                role: players.role,
                rosterName: players.rosterName,
                slug: players.slug,
            })
            .from(players)
            .where(and(eq(players.teamId, team.id), isNull(players.deathdate))),
        db
            .select({
                id: leagues.id,
                name: leagues.name,
                shortName: leagues.shortName,
                slug: leagues.slug,
            })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
            .where(eq(teamLeagues.teamId, team.id)),
        db
            .select()
            .from(teamSocialLinks)
            .where(eq(teamSocialLinks.teamId, team.id)),
    ])

    const playerIds = teamPlayers.map(p => p.id)
    const [natMap, playerSummoners] =
        playerIds.length > 0
            ? await Promise.all([
                  loadNationalities(db, playerIds),
                  db
                      .select({
                          leaguePoints: summoners.leaguePoints,
                          losses: summoners.losses,
                          playerId: summoners.playerId,
                          rank: summoners.rank,
                          rankScore: summonerRankScore,
                          region: summoners.region,
                          wins: summoners.wins,
                      })
                      .from(summoners)
                      .where(inArray(summoners.playerId, playerIds))
                      .orderBy(
                          summoners.playerId,
                          desc(summonerRankScore),
                          desc(summoners.leaguePoints)
                      ),
              ])
            : [new Map<number, { code: string }[]>(), []]

    const bestSummonerMap = new Map<
        number,
        {
            leaguePoints: null | number
            losses: null | number
            rank: null | string
            region: null | string
            wins: null | number
        }
    >()
    for (const row of playerSummoners) {
        if (!row.playerId || bestSummonerMap.has(row.playerId)) continue
        bestSummonerMap.set(row.playerId, {
            leaguePoints: row.leaguePoints,
            losses: row.losses,
            rank: row.rank,
            region: row.region,
            wins: row.wins,
        })
    }

    return {
        ...team,
        leagues: teamLeagueData,
        players: teamPlayers.map(p => ({
            ...p,
            nationalities: (natMap.get(p.id) ?? []).map(({ code }) => code),
            summoner: bestSummonerMap.get(p.id) ?? null,
        })),
        socialLinks,
    }
}

export async function getCountries(filters: ListFilters) {
    const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
    const rows = await db
        .selectDistinct({ code: playerNationalities.countryCode })
        .from(playerNationalities)
        .orderBy(asc(playerNationalities.countryCode))

    const query = filters.search?.toLowerCase()
    const countries = rows
        .map(({ code }) => ({
            code,
            name: regionNames.of(code.toUpperCase()) ?? code.toUpperCase(),
        }))
        .filter(
            country =>
                !query ||
                country.code.toLowerCase().includes(query) ||
                country.name.toLowerCase().includes(query)
        )

    return {
        data: countries.slice(filters.offset, filters.offset + filters.limit),
        total: countries.length,
    }
}

export async function getLeagueBySlug(slug: string) {
    const league = await findLeagueBySlug(slug)
    if (!league) throw new NotFoundError('League not found')
    return league
}

export async function getLeagues(filters: ListFilters) {
    const { limit, offset } = filters

    const conditions: SQL[] = [eq(leagues.isOfficial, true)]
    if (filters.search) {
        conditions.push(leagueFilter(filters.search))
    }
    const where = and(...conditions)

    const levelOrder = sql`CASE ${leagues.level} WHEN 'Primary' THEN 1 WHEN 'Secondary' THEN 2 ELSE 3 END`
    const teamCount = sql`(SELECT COUNT(*) FROM team_leagues WHERE team_leagues.league_id = ${leagues.id})`
    const leaguesList = await db
        .select()
        .from(leagues)
        .where(where)
        .orderBy(levelOrder, desc(teamCount))
        .limit(limit)
        .offset(offset)

    const leagueIds = leaguesList.map(l => l.id)
    const teamData =
        leagueIds.length > 0
            ? await db
                  .select({
                      leagueId: teamLeagues.leagueId,
                      teamId: teams.id,
                      teamLogo: teams.logo,
                      teamName: teams.name,
                      teamSlug: teams.slug,
                  })
                  .from(teamLeagues)
                  .innerJoin(teams, eq(teamLeagues.teamId, teams.id))
                  .where(
                      and(
                          inArray(teamLeagues.leagueId, leagueIds),
                          eq(teams.isDisbanded, false),
                          eq(teams.isRenamed, false)
                      )
                  )
            : []

    const teamsByLeague = Map.groupBy(teamData, row => row.leagueId)

    const data = leaguesList.map(l => ({
        ...l,
        teams: (teamsByLeague.get(l.id) ?? []).map(t => ({
            id: t.teamId,
            logo: t.teamLogo,
            name: t.teamName,
            slug: t.teamSlug,
        })),
    }))

    const [counted] = await db
        .select({ total: count() })
        .from(leagues)
        .where(where)

    return { data, total: counted?.total ?? 0 }
}

export function getRanks() {
    return RANKS.map((r, i) => ({ id: r, name: r, order: i + 1 }))
}

export function getRegions() {
    return SUMMONER_REGIONS
}

export async function getSeasons() {
    return db.query.seasons.findMany({
        orderBy: [asc(seasons.order)],
        with: {
            splits: {
                orderBy: [asc(splits.order)],
                with: {
                    regionWindows: true,
                },
            },
        },
    })
}

export async function getTeamBySlug(slug: string) {
    const team = await findTeamBySlug(slug)
    if (!team) throw new NotFoundError('Team not found')
    return team
}

export async function getTeams(filters: TeamListFilters) {
    const { limit, offset } = filters

    const conditions = [
        eq(teams.isDisbanded, false),
        eq(teams.isRenamed, false),
    ]
    if (filters.search) {
        conditions.push(teamFilter(filters.search))
    }
    if (filters.league) {
        conditions.push(
            inArray(
                teams.id,
                db
                    .select({ teamId: teamLeagues.teamId })
                    .from(teamLeagues)
                    .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
                    .where(eq(leagues.slug, filters.league))
            )
        )
    }
    const where = and(...conditions)

    const teamsList = await db
        .select()
        .from(teams)
        .where(where)
        .orderBy(
            desc(teams.hasOrganization),
            sql`(SELECT MIN(CASE ${leagues.level} WHEN 'Primary' THEN 1 WHEN 'Secondary' THEN 2 ELSE 3 END) FROM ${teamLeagues} INNER JOIN ${leagues} ON ${teamLeagues.leagueId} = ${leagues.id} WHERE ${teamLeagues.teamId} = ${teams.id}) ASC NULLS LAST`,
            asc(teams.name)
        )
        .limit(limit)
        .offset(offset)

    const teamIds = teamsList.map(t => t.id)
    const leagueData =
        teamIds.length > 0
            ? await db
                  .select({
                      leagueName: leagues.name,
                      leagueSlug: leagues.slug,
                      teamId: teamLeagues.teamId,
                  })
                  .from(teamLeagues)
                  .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
                  .where(inArray(teamLeagues.teamId, teamIds))
            : []

    const leaguesByTeam = Map.groupBy(leagueData, row => row.teamId)

    const data = teamsList.map(team => ({
        ...team,
        leagues: (leaguesByTeam.get(team.id) ?? []).map(l => ({
            name: l.leagueName,
            slug: l.leagueSlug,
        })),
    }))

    const [counted] = await db
        .select({ total: count() })
        .from(teams)
        .where(where)

    return { data, total: counted?.total ?? 0 }
}
