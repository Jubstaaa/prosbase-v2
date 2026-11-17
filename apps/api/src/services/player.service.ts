import { db } from '@prosbase/db'
import {
    players, playerNationalities,
    teams, leagues, teamLeagues,
    summoners,
    playerPentakillVideos,
    seasons,
    splits,
    summonerArchives,
    scoreboardPlayers,
} from '@prosbase/db'
import { eq, and, count, sql, desc, inArray, isNotNull, type SQL, isNull, lt, or } from 'drizzle-orm'
import { getStreamByPlayerId } from './stream.service.ts'
import { encodeCursor, decodeCursor } from '../lib/utils.ts'
import { playerSlugIs } from '../lib/player-slug.ts'

function visiblePlayerCondition() {
    return isNull(players.deathdate)
}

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
        // Apex tiers are one LP ladder in practice. A stale challenger tag with lower LP
        // should not beat a much higher grandmaster/master LP when comparing peaks.
        return TIER_SCORES.MASTER * 10000 + lp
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

function pickBetterPeak(
    left: { rank: string | null; leaguePoints: number },
    right: { rank: string | null; leaguePoints: number },
) {
    return rankToScore(right.rank, right.leaguePoints) > rankToScore(left.rank, left.leaguePoints) ? right : left
}

const LEADERBOARD_RANK_SCORE = sql<number>`CASE
    WHEN ${summoners.rank} LIKE 'CHALLENGER%' THEN 30
    WHEN ${summoners.rank} LIKE 'GRANDMASTER%' THEN 29
    WHEN ${summoners.rank} LIKE 'MASTER%' THEN 28
    WHEN ${summoners.rank} LIKE 'DIAMOND I' THEN 27
    WHEN ${summoners.rank} LIKE 'DIAMOND II' THEN 26
    WHEN ${summoners.rank} LIKE 'DIAMOND III' THEN 25
    WHEN ${summoners.rank} LIKE 'DIAMOND IV' THEN 24
    WHEN ${summoners.rank} LIKE 'EMERALD I' THEN 23
    WHEN ${summoners.rank} LIKE 'EMERALD II' THEN 22
    WHEN ${summoners.rank} LIKE 'EMERALD III' THEN 21
    WHEN ${summoners.rank} LIKE 'EMERALD IV' THEN 20
    ELSE 0
END`

// Placements are the same for every player, so each overview shares one ranked list per
// region instead of recomputing all pros on every request.
const PLACEMENT_TTL_MS = 60_000
const placementCache = new Map<string, { expiresAt: number; rows: ReturnType<typeof loadPlacementRows> }>()

function getPlacementRows(region?: string | null) {
    const key = region ?? ''
    const hit = placementCache.get(key)
    if (hit && hit.expiresAt > Date.now()) return hit.rows

    const rows = loadPlacementRows(region)
    placementCache.set(key, { expiresAt: Date.now() + PLACEMENT_TTL_MS, rows })
    rows.catch(() => placementCache.delete(key))
    return rows
}

async function loadPlacementRows(region?: string | null) {
    const conditions: SQL[] = [isNotNull(summoners.playerId), isNull(players.deathdate)]

    if (region) {
        conditions.push(eq(summoners.region, region))
    }

    const rows = await db
        .selectDistinctOn([summoners.playerId], {
            playerId: players.id,
            role: players.role,
            region: summoners.region,
            rankScore: LEADERBOARD_RANK_SCORE,
            leaguePoints: summoners.leaguePoints,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(and(...conditions))
        .orderBy(summoners.playerId, desc(LEADERBOARD_RANK_SCORE), desc(summoners.leaguePoints))

    rows.sort((a, b) => {
        if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore
        return (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)
    })

    const playerIds = rows.map(row => row.playerId)
    const nationalities = playerIds.length > 0
        ? await db
            .select({
                playerId: playerNationalities.playerId,
                code: playerNationalities.countryCode,
            })
            .from(playerNationalities)
            .where(inArray(playerNationalities.playerId, playerIds))
        : []

    const nationalityMap = new Map<number, string[]>()
    for (const nationality of nationalities) {
        const codes = nationalityMap.get(nationality.playerId) ?? []
        codes.push(nationality.code)
        nationalityMap.set(nationality.playerId, codes)
    }

    return rows.map((row, index) => ({
        placement: index + 1,
        playerId: row.playerId,
        role: row.role?.toLowerCase() ?? null,
        region: row.region,
        countryCodes: nationalityMap.get(row.playerId) ?? [],
    }))
}

function findPlacement(
    rows: Array<{ placement: number; playerId: number; role: string | null; countryCodes: string[] }>,
    playerId: number,
    filters: { role?: string | null; countryCode?: string | null } = {},
) {
    const filteredRows = rows.filter((row) => {
        if (filters.role && row.role !== filters.role.toLowerCase()) return false
        if (filters.countryCode && !row.countryCodes.includes(filters.countryCode)) return false
        return true
    })

    const placement = filteredRows.findIndex((row) => row.playerId === playerId)
    return placement === -1 ? null : placement + 1
}

export async function getPlayerBySlug(slug: string) {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        with: {
            team: true,
            nationalities: true,
            socialLinks: true,
        },
    })

    if (!player) return null

    const [summonerList, leagueData, stream] = await Promise.all([
        db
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
            .where(eq(summoners.playerId, player.id)),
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
            : Promise.resolve([]),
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
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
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
            createdAt: summoners.createdAt,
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
        createdAt: summoner.createdAt,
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
    const uniqueRegions = [...new Set(accounts.map(a => a.region).filter(Boolean))]
    const [globalRows, ...regionalRows] = await Promise.all([
        getPlacementRows(),
        ...uniqueRegions.map(region => getPlacementRows(region)),
    ])
    const regionalRowsMap = new Map(
        uniqueRegions.map((region, idx) => [region, regionalRows[idx]])
    )

    const placementsByAccount = Object.fromEntries(accounts.map((account) => {
        const regionRows = regionalRowsMap.get(account.region) ?? []
        const role = player.role?.toLowerCase() ?? null
        const countryCode = primaryCountryCode

        return [account.id, {
            global: {
                label: 'GB',
                overall: findPlacement(globalRows, player.id),
                role: findPlacement(globalRows, player.id, { role }),
                country: findPlacement(globalRows, player.id, { countryCode }),
                roleCountry: findPlacement(globalRows, player.id, { role, countryCode }),
            },
            region: {
                label: account.region,
                overall: findPlacement(regionRows, player.id),
                role: findPlacement(regionRows, player.id, { role }),
                country: findPlacement(regionRows, player.id, { countryCode }),
                roleCountry: findPlacement(regionRows, player.id, { role, countryCode }),
            },
        }]
    }))

    const currentSplit = await db.query.splits.findFirst({
        where: eq(splits.isCurrent, true),
        with: {
            season: true,
        },
    })

    const archivedRows = await db
        .select({
            summonerId: summoners.id,
            seasonId: seasons.id,
            rank: summonerArchives.rank,
            peakedLp: summonerArchives.peakedLp,
        })
        .from(summonerArchives)
        .innerJoin(summoners, eq(summonerArchives.summonerId, summoners.id))
        .innerJoin(splits, eq(summonerArchives.splitId, splits.id))
        .innerJoin(seasons, eq(splits.seasonId, seasons.id))
        .where(eq(summoners.playerId, player.id))

    const peakSummaryByAccount = Object.fromEntries(accounts.map((account) => {
        const accountArchivedRows = archivedRows.filter(row => row.summonerId === account.id)
        const archivedAllTimePeak = accountArchivedRows.reduce<{ rank: string | null; leaguePoints: number }>(
            (best, row) => pickBetterPeak(best, {
                rank: row.rank ?? null,
                leaguePoints: row.peakedLp ?? 0,
            }),
            { rank: null, leaguePoints: 0 },
        )

        const archivedCurrentSeasonPeak = currentSplit?.seasonId
            ? accountArchivedRows
                .filter(row => row.seasonId === currentSplit.seasonId)
                .reduce<{ rank: string | null; leaguePoints: number }>(
                    (best, row) => pickBetterPeak(best, {
                        rank: row.rank ?? null,
                        leaguePoints: row.peakedLp ?? 0,
                    }),
                    { rank: null, leaguePoints: 0 },
                )
            : { rank: null, leaguePoints: 0 }

        const liveCurrentPeak = {
            rank: account.rank ?? null,
            leaguePoints: account.leaguePoints ?? 0,
        }

        // `peaked_*` on live summoners can drift or remain stale. Use current live rank
        // as the only non-archived fallback and let archives stay authoritative for peaks.
        const liveAllTimePeak = {
            rank: account.rank ?? null,
            leaguePoints: account.leaguePoints ?? 0,
        }

        return [account.id, {
            seasonPeak: pickBetterPeak(archivedCurrentSeasonPeak, liveCurrentPeak),
            allTimePeak: pickBetterPeak(archivedAllTimePeak, liveAllTimePeak),
        }]
    }))

    const archivedAllTimePeak = archivedRows.reduce<{ rank: string | null; leaguePoints: number }>(
        (best, row) => pickBetterPeak(best, {
            rank: row.rank ?? null,
            leaguePoints: row.peakedLp ?? 0,
        }),
        { rank: null, leaguePoints: 0 },
    )

    const archivedCurrentSeasonPeak = currentSplit?.seasonId
        ? archivedRows
            .filter(row => row.seasonId === currentSplit.seasonId)
            .reduce<{ rank: string | null; leaguePoints: number }>(
                (best, row) => pickBetterPeak(best, {
                    rank: row.rank ?? null,
                    leaguePoints: row.peakedLp ?? 0,
                }),
                { rank: null, leaguePoints: 0 },
            )
        : { rank: null, leaguePoints: 0 }

    const liveCurrentPeak = {
        rank: currentBestAccount?.rank ?? null,
        leaguePoints: currentBestAccount?.leaguePoints ?? 0,
    }

    // Keep overview aligned with records: archives are authoritative for peak history,
    // current live rank is only a fallback for non-archived recent progress.
    const liveAllTimePeak = {
        rank: currentBestAccount?.rank ?? null,
        leaguePoints: currentBestAccount?.leaguePoints ?? 0,
    }

    const seasonPeak = pickBetterPeak(archivedCurrentSeasonPeak, liveCurrentPeak)
    const allTimePeak = pickBetterPeak(archivedAllTimePeak, liveAllTimePeak)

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
            seasonPeak,
            allTimePeak,
            totalWins,
            totalLosses,
            totalGames,
            winRate: totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0,
            lastUpdated,
        },
        peakSummaryByAccount,
        placementsByAccount,
        accounts,
    }
}

async function findVisiblePlayerId(slug: string): Promise<number | null> {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        columns: { id: true },
    })
    return player?.id ?? null
}

interface StatAgg {
    games: number
    wins: number
    kills: number
    deaths: number
    assists: number
    cs: number
    vision: number
    gold: number
    damage: number
    teamKills: number
    teamGold: number
    minutes: number
}

function newAgg(): StatAgg {
    return { games: 0, wins: 0, kills: 0, deaths: 0, assists: 0, cs: 0, vision: 0, gold: 0, damage: 0, teamKills: 0, teamGold: 0, minutes: 0 }
}

function addToAgg(agg: StatAgg, row: any) {
    agg.games += 1
    agg.wins += row.win ? 1 : 0
    agg.kills += row.kills ?? 0
    agg.deaths += row.deaths ?? 0
    agg.assists += row.assists ?? 0
    agg.cs += row.cs ?? 0
    agg.vision += row.visionScore ?? 0
    agg.gold += row.gold ?? 0
    agg.damage += row.damageToChampions ?? 0
    agg.teamKills += row.teamKills ?? 0
    agg.teamGold += row.teamGold ?? 0
    agg.minutes += row.gameLengthMin ?? 0
}

function finalizeAgg(agg: StatAgg) {
    const g = agg.games || 1
    const perMin = (sum: number) => (agg.minutes > 0 ? sum / agg.minutes : 0)
    return {
        games: agg.games,
        wins: agg.wins,
        losses: agg.games - agg.wins,
        winRate: agg.games > 0 ? agg.wins / agg.games : 0,
        kills: agg.kills / g,
        deaths: agg.deaths / g,
        assists: agg.assists / g,
        kda: agg.deaths > 0 ? (agg.kills + agg.assists) / agg.deaths : agg.kills + agg.assists,
        cs: agg.cs / g,
        csPerMin: perMin(agg.cs),
        visionScore: agg.vision / g,
        visionPerMin: perMin(agg.vision),
        gold: agg.gold / g,
        goldPerMin: perMin(agg.gold),
        damage: agg.damage / g,
        damagePerMin: perMin(agg.damage),
        killParticipation: agg.teamKills > 0 ? (agg.kills + agg.assists) / agg.teamKills : 0,
        killShare: agg.teamKills > 0 ? agg.kills / agg.teamKills : 0,
        goldShare: agg.teamGold > 0 ? agg.gold / agg.teamGold : 0,
        totalKills: agg.kills,
        totalDeaths: agg.deaths,
        totalAssists: agg.assists,
        totalCs: agg.cs,
        totalVision: agg.vision,
        totalDamage: agg.damage,
        totalGold: agg.gold,
    }
}

export async function getPlayerStatsBySlug(slug: string) {
    const playerId = await findVisiblePlayerId(slug)
    if (!playerId) return null

    const rows = await db
        .select({
            champion: scoreboardPlayers.champion,
            kills: scoreboardPlayers.kills,
            deaths: scoreboardPlayers.deaths,
            assists: scoreboardPlayers.assists,
            cs: scoreboardPlayers.cs,
            visionScore: scoreboardPlayers.visionScore,
            gold: scoreboardPlayers.gold,
            damageToChampions: scoreboardPlayers.damageToChampions,
            teamKills: scoreboardPlayers.teamKills,
            teamGold: scoreboardPlayers.teamGold,
            gameLengthMin: scoreboardPlayers.gameLengthMin,
            win: scoreboardPlayers.win,
            overviewPage: scoreboardPlayers.overviewPage,
            tournament: scoreboardPlayers.tournament,
            playedAt: scoreboardPlayers.playedAt,
        })
        .from(scoreboardPlayers)
        .where(eq(scoreboardPlayers.playerId, playerId))

    if (rows.length === 0) return { playerId, slug, career: null, tournaments: [] }

    const tournamentMap = new Map<string, {
        overviewPage: string
        tournament: string | null
        latest: number
        overall: StatAgg
        champions: Map<string, StatAgg>
    }>()

    const careerOverall = newAgg()
    const careerChampions = new Map<string, StatAgg>()

    for (const row of rows) {
        const key = row.overviewPage
        let t = tournamentMap.get(key)
        if (!t) {
            t = { overviewPage: key, tournament: row.tournament, latest: 0, overall: newAgg(), champions: new Map() }
            tournamentMap.set(key, t)
        }
        const playedMs = row.playedAt ? new Date(row.playedAt).getTime() : 0
        if (playedMs > t.latest) t.latest = playedMs
        addToAgg(t.overall, row)
        let champAgg = t.champions.get(row.champion)
        if (!champAgg) {
            champAgg = newAgg()
            t.champions.set(row.champion, champAgg)
        }
        addToAgg(champAgg, row)

        addToAgg(careerOverall, row)
        let careerChampAgg = careerChampions.get(row.champion)
        if (!careerChampAgg) {
            careerChampAgg = newAgg()
            careerChampions.set(row.champion, careerChampAgg)
        }
        addToAgg(careerChampAgg, row)
    }

    const tournaments = [...tournamentMap.values()]
        .sort((a, b) => b.latest - a.latest)
        .map((t) => ({
            overviewPage: t.overviewPage,
            tournament: t.tournament,
            year: t.latest ? new Date(t.latest).getFullYear() : null,
            overall: finalizeAgg(t.overall),
            champions: [...t.champions.entries()]
                .map(([champion, agg]) => ({ champion, ...finalizeAgg(agg) }))
                .sort((a, b) => b.games - a.games || b.winRate - a.winRate),
        }))

    const career = {
        overall: finalizeAgg(careerOverall),
        champions: [...careerChampions.entries()]
            .map(([champion, agg]) => ({ champion, ...finalizeAgg(agg) }))
            .sort((a, b) => b.games - a.games || b.winRate - a.winRate),
    }

    return { playerId, slug, career, tournaments }
}

export async function getPlayerPentakillsBySlug(slug: string) {
    const playerId = await findVisiblePlayerId(slug)
    if (playerId === null) return null

    const rows = await db
        .select({
            id: playerPentakillVideos.id,
            championId: playerPentakillVideos.championId,
            url: playerPentakillVideos.url,
            createdAt: playerPentakillVideos.createdAt,
            updatedAt: playerPentakillVideos.updatedAt,
        })
        .from(playerPentakillVideos)
        .where(eq(playerPentakillVideos.playerId, playerId))
        .orderBy(desc(playerPentakillVideos.createdAt), desc(playerPentakillVideos.id))

    return {
        data: rows,
        total: rows.length,
    }
}

export async function playerHasPentakills(slug: string): Promise<boolean> {
    const playerId = await findVisiblePlayerId(slug)
    if (playerId === null) return false
    const rows = await db
        .select({ id: playerPentakillVideos.id })
        .from(playerPentakillVideos)
        .where(eq(playerPentakillVideos.playerId, playerId))
        .limit(1)
    return rows.length > 0
}

export async function getPlayers(filters: any) {
    const limit = Number(filters.limit) || 20
    const cursor = decodeCursor(filters.cursor)

    const conditions = [visiblePlayerCondition()]

    if (filters.role) {
        conditions.push(eq(sql`LOWER(${players.role})`, filters.role.toLowerCase()))
    }
    if (filters.search) {
        const term = String(filters.search).trim()
        const hashIndex = term.indexOf('#')
        const namePart = hashIndex === -1 ? term : term.slice(0, hashIndex).trim()
        const tagPart = hashIndex === -1 ? '' : term.slice(hashIndex + 1).trim()
        const like = '%' + namePart + '%'
        const summonerWhere = tagPart
            ? sql`${summoners.gameName} ILIKE ${like} AND ${summoners.tagLine} ILIKE ${'%' + tagPart + '%'}`
            : sql`${summoners.gameName} ILIKE ${like}`
        const searchCond = or(
            sql`${players.rosterName} ILIKE ${like}`,
            inArray(players.id, db.select({ pid: summoners.playerId }).from(summoners).where(summonerWhere)),
        )
        if (searchCond) conditions.push(searchCond)
    }
    if (cursor) {
        const keyset = or(
            lt(players.peakLp, cursor.value),
            and(eq(players.peakLp, cursor.value), lt(players.id, cursor.id)),
        )
        if (keyset) conditions.push(keyset)
    }

    const where = and(...conditions)

    const raw = await db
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
            peakLp: players.peakLp,
        })
        .from(players)
        .where(where)
        .orderBy(desc(players.peakLp), desc(players.id))
        .limit(limit + 1)

    const hasMore = raw.length > limit
    const playerRows = hasMore ? raw.slice(0, limit) : raw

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

    const mapped = playerRows.map(p => ({
        ...p,
        team: p.teamId ? teamMap.get(p.teamId) ?? null : null,
        nationalities: natMap.get(p.id) ?? [],
    }))

    const last = playerRows[playerRows.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.peakLp, last.id) : null
    return { data: mapped, meta: { limit, hasNextPage: hasMore, nextCursor } }
}

export async function getPlayerRecords(slug: string) {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
    })
    if (!player) return null

    const archivedRows = await db
        .select({
            seasonId: seasons.id,
            seasonName: seasons.name,
            seasonOrder: seasons.order,
            splitId: splits.id,
            splitName: splits.name,
            splitOrder: splits.order,
            rank: summonerArchives.rank,
            peakedLp: summonerArchives.peakedLp,
            createdAt: summonerArchives.createdAt,
        })
        .from(summonerArchives)
        .innerJoin(summoners, eq(summonerArchives.summonerId, summoners.id))
        .innerJoin(splits, eq(summonerArchives.splitId, splits.id))
        .innerJoin(seasons, eq(splits.seasonId, seasons.id))
        .where(eq(summoners.playerId, player.id))

    const grouped = new Map<number, {
        seasonId: number
        seasonName: string
        seasonOrder: number
        seasonPeak: { rank: string | null; leaguePoints: number }
        splits: Array<{ splitId: number; splitName: string; splitOrder: number; peak: { rank: string | null; leaguePoints: number } }>
    }>()

    for (const row of archivedRows) {
        const splitPeakRank = row.rank ?? null
        const splitPeakLp = row.peakedLp ?? 0
        const existing = grouped.get(row.seasonId) ?? {
            seasonId: row.seasonId,
            seasonName: row.seasonName,
            seasonOrder: row.seasonOrder,
            seasonPeak: { rank: splitPeakRank, leaguePoints: splitPeakLp },
            splits: [],
        }

        if (rankToScore(splitPeakRank, splitPeakLp) > rankToScore(existing.seasonPeak.rank, existing.seasonPeak.leaguePoints)) {
            existing.seasonPeak = { rank: splitPeakRank, leaguePoints: splitPeakLp }
        }

        const existingSplit = existing.splits.find(split => split.splitId === row.splitId)

        if (!existingSplit) {
            existing.splits.push({
                splitId: row.splitId,
                splitName: row.splitName ?? `Split ${row.splitOrder}`,
                splitOrder: row.splitOrder,
                peak: {
                    rank: splitPeakRank,
                    leaguePoints: splitPeakLp,
                },
            })
        } else if (rankToScore(splitPeakRank, splitPeakLp) > rankToScore(existingSplit.peak.rank, existingSplit.peak.leaguePoints)) {
            existingSplit.peak = {
                rank: splitPeakRank,
                leaguePoints: splitPeakLp,
            }
        }

        grouped.set(row.seasonId, existing)
    }

    const seasonsList = [...grouped.values()]
        .sort((a, b) => a.seasonOrder - b.seasonOrder)
        .map((season) => ({
            ...season,
            splits: season.splits.sort((a, b) => a.splitOrder - b.splitOrder),
        }))

    const allTimePeak = seasonsList.reduce<{ rank: string | null; leaguePoints: number }>(
        (best, season) => rankToScore(season.seasonPeak.rank, season.seasonPeak.leaguePoints) > rankToScore(best.rank, best.leaguePoints)
            ? season.seasonPeak
            : best,
        { rank: null, leaguePoints: 0 },
    )

    return {
        playerId: player.id,
        playerSlug: player.slug,
        seasons: seasonsList,
        allTimePeak,
    }
}
