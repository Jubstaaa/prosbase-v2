import { db } from '@prosbase/db'
import {
    players, playerNationalities,
    teams, leagues, teamLeagues,
    summoners,
} from '@prosbase/db'
import { eq, and, count, sql, desc, inArray } from 'drizzle-orm'
import { getStreamByPlayerId } from './stream.service.ts'

const TIER_SCORES: Record<string, number> = {
    UNRANKED: 0,
    IRON: 1,
    BRONZE: 2,
    SILVER: 3,
    GOLD: 4,
    PLATINUM: 5,
    EMERALD: 6,
    DIAMOND: 7,
    MASTER: 8,
    GRANDMASTER: 9,
    CHALLENGER: 10,
}

function rankToScore(rank: string | null | undefined, lp = 0) {
    if (!rank) return 0
    const [tier = 'UNRANKED', division = 'IV'] = rank.toUpperCase().split(' ')
    const tierScore = TIER_SCORES[tier] ?? 0
    const divisionScore = ['IV', 'III', 'II', 'I'].indexOf(division)

    if (tierScore >= TIER_SCORES.MASTER) {
        return tierScore * 10000 + lp
    }

    return tierScore * 10000 + Math.max(divisionScore, 0) * 1000 + lp
}

function pickBestAccount<T extends {
    rank?: string | null
    leaguePoints?: number | null
    peakedRank?: string | null
    peakedLp?: number | null
}>(
    accounts: T[],
    mode: 'current' | 'peak',
) {
    return [...accounts].sort((a, b) => {
        const aScore = mode === 'current'
            ? rankToScore(a.rank, a.leaguePoints ?? 0)
            : rankToScore(a.peakedRank, a.peakedLp ?? 0)
        const bScore = mode === 'current'
            ? rankToScore(b.rank, b.leaguePoints ?? 0)
            : rankToScore(b.peakedRank, b.peakedLp ?? 0)
        return bScore - aScore
    })[0] ?? null
}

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
            profileIcon: summoners.profileIcon,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            peakedRank: summoners.peakedRank,
            peakedLp: summoners.peakedLp,
            updatedAt: summoners.updatedAt,
        })
        .from(summoners)
        .where(eq(summoners.playerId, player.id))

    const primaryCountryCode = player.nationalities?.[0]?.countryCode ?? null

    const accounts = summonerList.map((summoner) => ({
        id: summoner.id,
        gameName: summoner.gameName,
        tagLine: summoner.tagLine,
        region: summoner.region,
        profileIcon: summoner.profileIcon,
        role: player.role?.toLowerCase() ?? null,
        countryCode: primaryCountryCode,
        rank: summoner.rank,
        leaguePoints: summoner.leaguePoints,
        wins: summoner.wins,
        losses: summoner.losses,
        peakedRank: summoner.peakedRank,
        peakedLp: summoner.peakedLp,
        updatedAt: summoner.updatedAt,
    }))

    const currentBestAccount = pickBestAccount(accounts, 'current')
    const peakBestAccount = pickBestAccount(accounts, 'peak')
    const totalWins = accounts.reduce((sum, account) => sum + (account.wins ?? 0), 0)
    const totalLosses = accounts.reduce((sum, account) => sum + (account.losses ?? 0), 0)
    const totalGames = totalWins + totalLosses
    const selectedAccount = currentBestAccount ?? accounts[0] ?? null
    const lastUpdated = accounts
        .map(account => account.updatedAt)
        .filter(Boolean)
        .sort((a, b) => new Date(b!).getTime() - new Date(a!).getTime())[0] ?? null

    return {
        playerId: player.id,
        slug: player.slug,
        rosterName: player.rosterName,
        realName: player.realName,
        role: player.role,
        countryCode: primaryCountryCode,
        summary: {
            selectedAccountId: selectedAccount?.id ?? null,
            currentRank: {
                rank: currentBestAccount?.rank ?? null,
                leaguePoints: currentBestAccount?.leaguePoints ?? 0,
            },
            seasonPeak: {
                rank: peakBestAccount?.peakedRank ?? currentBestAccount?.rank ?? null,
                leaguePoints: peakBestAccount?.peakedLp ?? currentBestAccount?.leaguePoints ?? 0,
            },
            allTimePeak: {
                rank: peakBestAccount?.peakedRank ?? currentBestAccount?.rank ?? null,
                leaguePoints: peakBestAccount?.peakedLp ?? currentBestAccount?.leaguePoints ?? 0,
            },
            totalWins,
            totalLosses,
            totalGames,
            winRate: totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0,
            lastUpdated,
        },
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
