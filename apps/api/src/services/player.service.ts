import { db } from '@prosbase/db'
import {
    players, playerNationalities, socialMediaLinks,
    summoners, summonerArchives, streams,
    teams, teamLeagues,
    leagues, countries, summonerRegions, ranks, splits,
} from '@prosbase/db'
import { eq, and, like, inArray, desc, asc, sql } from 'drizzle-orm'

export async function getPlayers(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const conditions = []

    if (filters.search) {
        conditions.push(like(players.rosterName, `%${filters.search}%`))
    }

    const rows = await db
        .select({
            id: players.id,
            rosterName: players.rosterName,
            slug: players.slug,
            role: players.role,
            roleType: players.roleType,
            photo: players.photo,
            teamId: players.teamId,
            teamName: teams.name,
            teamLogo: teams.logo,
            teamSlug: teams.slug,
        })
        .from(players)
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(asc(players.rosterName))
        .limit(filters.limit)
        .offset(filters.offset)

    return rows.map((row) => ({
        id: row.id,
        rosterName: row.rosterName,
        slug: row.slug,
        role: row.role,
        roleType: row.roleType,
        photo: row.photo,
        team: row.teamId
            ? { name: row.teamName, logo: row.teamLogo, slug: row.teamSlug }
            : null,
    }))
}

export async function getPlayerBySlug(slug: string) {
    const [player] = await db
        .select()
        .from(players)
        .where(eq(players.slug, slug))
        .limit(1)

    if (!player) return null

    const [
        summonersList,
        nationalitiesList,
        socialLinks,
        teamData,
        streamData,
    ] = await Promise.all([
        db
            .select({
                id: summoners.id,
                gameName: summoners.gameName,
                tagLine: summoners.tagLine,
                rank: summoners.rank,
                leaguePoints: summoners.leaguePoints,
                peakedLp: summoners.peakedLp,
                peakedRank: summoners.peakedRank,
                wins: summoners.wins,
                losses: summoners.losses,
                profileIcon: summoners.profileIcon,
                summonerLevel: summoners.summonerLevel,
                regionCode: summonerRegions.code,
                regionName: summonerRegions.name,
                rankOrder: ranks.order,
            })
            .from(summoners)
            .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
            .leftJoin(ranks, eq(summoners.rank, ranks.id))
            .where(eq(summoners.playerId, player.id))
            .orderBy(desc(ranks.order), desc(summoners.leaguePoints)),
        db
            .select({ code: countries.code, name: countries.name })
            .from(playerNationalities)
            .innerJoin(countries, eq(playerNationalities.countryId, countries.id))
            .where(eq(playerNationalities.playerId, player.id)),
        db
            .select({ platform: socialMediaLinks.platform, link: socialMediaLinks.link })
            .from(socialMediaLinks)
            .where(eq(socialMediaLinks.playerId, player.id)),
        player.teamId
            ? db
                .select({
                    name: teams.name,
                    logo: teams.logo,
                    slug: teams.slug,
                    shortName: teams.shortName,
                })
                .from(teams)
                .where(eq(teams.id, player.teamId))
                .limit(1)
                .then((r) => r[0] ?? null)
            : null,
        db
            .select()
            .from(streams)
            .where(eq(streams.playerId, player.id))
            .limit(1)
            .then((r) => r[0] ?? null),
    ])

    const teamLeaguesList = teamData && player.teamId
        ? await db
            .select({ name: leagues.name, logo: leagues.logo, slug: leagues.slug })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
            .where(eq(teamLeagues.teamId, player.teamId))
        : []

    return {
        id: player.id,
        realName: player.realName,
        rosterName: player.rosterName,
        slug: player.slug,
        birthdate: player.birthdate,
        role: player.role,
        roleType: player.roleType,
        photo: player.photo,
        lolfandomLink: player.lolfandomLink,
        nationalities: nationalitiesList,
        socialMediaLinks: socialLinks,
        team: teamData
            ? { ...teamData, leagues: teamLeaguesList }
            : null,
        summoners: summonersList,
        stream: streamData,
    }
}

export async function getPlayerRecords(slug: string) {
    const [player] = await db
        .select({ id: players.id })
        .from(players)
        .where(eq(players.slug, slug))
        .limit(1)

    if (!player) return null

    const summonerIds = await db
        .select({ id: summoners.id })
        .from(summoners)
        .where(eq(summoners.playerId, player.id))

    if (summonerIds.length === 0) return []

    return db
        .select({
            splitId: summonerArchives.splitId,
            splitName: splits.name,
            peakedLp: summonerArchives.peakedLp,
            peakedRank: summonerArchives.peakedRank,
            rankOrder: ranks.order,
        })
        .from(summonerArchives)
        .leftJoin(splits, eq(summonerArchives.splitId, splits.id))
        .leftJoin(ranks, eq(summonerArchives.peakedRank, ranks.id))
        .where(inArray(summonerArchives.summonerId, summonerIds.map((s) => s.id)))
        .orderBy(desc(ranks.order), desc(summonerArchives.peakedLp))
}
