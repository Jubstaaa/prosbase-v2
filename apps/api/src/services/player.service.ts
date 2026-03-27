import { db } from '@prosbase/db'
import {
    players, playerNationalities,
    teams, leagues, teamLeagues,
    summoners,
} from '@prosbase/db'
import { eq, and, count, sql, desc, inArray } from 'drizzle-orm'
import { getStreamByPlayerId } from './stream.service.ts'

export async function getPlayerBySlug(slug: string) {
    const player = await db.query.players.findFirst({
        where: eq(players.slug, slug),
        with: {
            team: true,
            nationalities: true,
            socialLinks: true,
        },
    })

    if (!player) return null

    const summonerList = await db
        .select({
            id: summoners.id,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            region: summoners.region,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            profileIcon: summoners.profileIcon,
        })
        .from(summoners)
        .where(eq(summoners.playerId, player.id))

    const [leagueData, stream] = await Promise.all([
        player.teamId
            ? db
                .select({
                    id: leagues.id,
                    name: leagues.name,
                    slug: leagues.slug,
                })
                .from(teamLeagues)
                .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
                .where(eq(teamLeagues.teamId, player.teamId))
            : [],
        getStreamByPlayerId(player.id, player.slug),
    ])

    return {
        ...player,
        nationalities: (player.nationalities ?? []).map(n => ({ code: n.countryCode })),
        leagues: leagueData,
        summoners: summonerList.map(s => ({
            ...s,
            region: { code: s.region, name: s.region },
        })),
        stream,
    }
}

export async function getPlayerOverviewBySlug(slug: string) {
    const player = await db.query.players.findFirst({
        where: eq(players.slug, slug),
        with: {
            nationalities: true,
        },
    })

    if (!player) return null

    const summonerList = await db
        .select({
            id: summoners.id,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            region: summoners.region,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
        })
        .from(summoners)
        .where(eq(summoners.playerId, player.id))

    const primaryCountryCode = player.nationalities?.[0]?.countryCode ?? null

    const accounts = summonerList.map((summoner) => ({
        id: summoner.id,
        gameName: summoner.gameName,
        tagLine: summoner.tagLine,
        region: summoner.region,
        role: player.role?.toLowerCase() ?? null,
        countryCode: primaryCountryCode,
        rank: summoner.rank,
        leaguePoints: summoner.leaguePoints,
        wins: summoner.wins,
        losses: summoner.losses,
    }))

    return {
        playerId: player.id,
        slug: player.slug,
        role: player.role,
        countryCode: primaryCountryCode,
        accounts,
    }
}

export async function getPlayers(filters: any) {
    const limit = Number(filters.limit) || 20
    const offset = Number(filters.offset) || 0

    const conditions = []

    if (filters.role) {
        conditions.push(eq(sql`LOWER(${players.role})`, filters.role.toLowerCase()))
    }
    if (filters.search) {
        conditions.push(sql`${players.rosterName} ILIKE ${'%' + filters.search + '%'}`)
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const maxLpSubquery = sql<number>`COALESCE((
        SELECT MAX(
            CASE "summoners"."rank"
                WHEN 'CHALLENGER I' THEN 30000
                WHEN 'GRANDMASTER I' THEN 20000
                WHEN 'MASTER I' THEN 10000
                ELSE 0
            END + COALESCE("summoners"."league_points", 0)
        )
        FROM "summoners"
        WHERE "summoners"."player_id" = ${players.id}
    ), 0)`

    const playerRows = await db
        .select({
            id: players.id,
            rosterName: players.rosterName,
            realName: players.realName,
            slug: players.slug,
            role: players.role,
            photo: players.photo,
            teamId: players.teamId,
            isRetired: players.isRetired,
            birthdate: players.birthdate,
            createdAt: players.createdAt,
            updatedAt: players.updatedAt,
        })
        .from(players)
        .where(where)
        .orderBy(desc(maxLpSubquery))
        .limit(limit)
        .offset(offset)

    const playerIds = playerRows.map(p => p.id)

    const [teamData, natData] = await Promise.all([
        playerIds.length > 0
            ? db.select().from(teams).where(inArray(teams.id, playerRows.map(p => p.teamId).filter(Boolean) as number[]))
            : [],
        playerIds.length > 0
            ? db.select().from(playerNationalities).where(inArray(playerNationalities.playerId, playerIds))
            : [],
    ])

    const teamMap = new Map(teamData.map(t => [t.id, t]))
    const natMap = new Map<number, { code: string }[]>()
    for (const n of natData) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push({ code: n.countryCode })
        natMap.set(n.playerId, arr)
    }

    const [{ total }] = await db.select({ total: count() }).from(players).where(where)

    const mapped = playerRows.map(p => ({
        ...p,
        team: p.teamId ? teamMap.get(p.teamId) ?? null : null,
        nationalities: natMap.get(p.id) ?? [],
    }))

    return { data: mapped, total: Number(total) }
}

export async function getPlayerRecords(slug: string) {
    const player = await db.query.players.findFirst({
        where: eq(players.slug, slug),
    })
    if (!player) return null
    return []
}
