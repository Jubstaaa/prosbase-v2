import { db } from '@prosbase/db'
import {
    players,
    playerNationalities,
    teams,
    leagues,
    teamLeagues,
    summoners,
    playerPentakillVideos,
    seasons,
    splits,
    scoreboardPlayers,
    peakHistory,
    peakScore,
} from '@prosbase/db'
import { eq, and, sql, desc, inArray, isNotNull, type SQL, isNull, lt, or } from 'drizzle-orm'
import { getStreamByPlayerId } from './stream.service.ts'
import { byRankThenLeaguePoints, summonerRankScore } from '../lib/rank-score.ts'
import { encodeCursor, decodeCursor } from '../lib/utils.ts'
import { playerSlugIs } from '../lib/player-slug.ts'
import { playerFilter } from '../lib/search-filters.ts'
import type { CursorResponse, PlayerListFilters, PlayerListRow, PlayerOverview, PlayerPeak, PlayerProfile } from '@prosbase/types'

function visiblePlayerCondition() {
    return isNull(players.deathdate)
}

type PeakRow = Awaited<ReturnType<typeof loadPeakHistory>>[number]

// Best first: every pick below is the first matching row, so ranking stays in peakScore().
function loadPeakHistory(playerId: number) {
    return db
        .select({
            summonerId: peakHistory.summonerId,
            splitId: peakHistory.splitId,
            region: peakHistory.region,
            rank: peakHistory.rank,
            leaguePoints: peakHistory.leaguePoints,
            regionPosition: peakHistory.regionPosition,
            seasonId: splits.seasonId,
            seasonName: seasons.name,
            seasonOrder: seasons.order,
            splitName: splits.name,
            splitOrder: splits.order,
        })
        .from(peakHistory)
        .leftJoin(splits, eq(splits.id, peakHistory.splitId))
        .leftJoin(seasons, eq(seasons.id, splits.seasonId))
        .where(eq(peakHistory.playerId, playerId))
        .orderBy(desc(peakHistory.score), sql`${peakHistory.splitId} DESC NULLS LAST`)
}

function toPeak(row: PeakRow | undefined): PlayerPeak {
    return {
        rank: row?.rank ?? null,
        leaguePoints: row?.leaguePoints ?? 0,
        region: row?.region ?? null,
        split: row?.seasonName ? [row.seasonName, row.splitName].filter(Boolean).join(' ') : null,
        regionPosition: row?.regionPosition ?? null,
    }
}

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
    // Callers get the rejection through `rows`; this only drops the failed load so the next
    // request retries instead of sharing the failure for the whole TTL.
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
            rankScore: summonerRankScore,
            leaguePoints: summoners.leaguePoints,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(and(...conditions))
        .orderBy(summoners.playerId, desc(summonerRankScore), desc(summoners.leaguePoints))

    rows.sort(byRankThenLeaguePoints)

    const playerIds = rows.map((row) => row.playerId)
    const nationalities =
        playerIds.length > 0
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

// What the SSR meta templates read, in one query: the full profile below costs five and
// runs for every unknown single-segment path a bot probes.
export async function getPlayerMetaBySlug(slug: string) {
    const [row] = await db
        .select({
            slug: players.slug,
            rosterName: players.rosterName,
            realName: players.realName,
            teamName: teams.name,
            role: players.role,
            photo: players.photo,
            hasSummoners: sql<boolean>`exists (select 1 from ${summoners} where ${summoners.playerId} = ${players.id})`,
        })
        .from(players)
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(and(playerSlugIs(slug), visiblePlayerCondition()))
        .limit(1)

    return row ?? null
}

export async function getPlayerBySlug(slug: string): Promise<PlayerProfile<Date> | null> {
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
        nationalities: (player.nationalities ?? []).map((n) => ({ code: n.countryCode })),
        leagues: leagueData,
        summoners: summonerList.map((s) => ({
            ...s,
            region: { code: s.region, name: s.region },
        })),
        stream,
    }
}

export async function getPlayerOverviewBySlug(slug: string): Promise<PlayerOverview<Date> | null> {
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
        .orderBy(desc(peakScore(summoners.rank, summoners.leaguePoints)))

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

    const currentBestAccount = accounts[0] ?? null
    const totalWins = accounts.reduce((sum, account) => sum + (account.wins ?? 0), 0)
    const totalLosses = accounts.reduce((sum, account) => sum + (account.losses ?? 0), 0)
    const totalGames = totalWins + totalLosses
    const selectedAccount = currentBestAccount ?? accounts[0] ?? null
    const lastUpdated =
        accounts
            .map((account) => account.updatedAt)
            .filter(Boolean)
            .sort((a, b) => new Date(b!).getTime() - new Date(a!).getTime())[0] ?? null
    const uniqueRegions = [...new Set(accounts.map((a) => a.region).filter(Boolean))]
    const [globalRows, ...regionalRows] = await Promise.all([
        getPlacementRows(),
        ...uniqueRegions.map((region) => getPlacementRows(region)),
    ])
    const regionalRowsMap = new Map(uniqueRegions.map((region, idx) => [region, regionalRows[idx]]))

    const placementsByAccount = Object.fromEntries(
        accounts.map((account) => {
            const regionRows = regionalRowsMap.get(account.region) ?? []
            const role = player.role?.toLowerCase() ?? null
            const countryCode = primaryCountryCode

            return [
                account.id,
                {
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
                },
            ]
        }),
    )

    const currentSplit = await db.query.splits.findFirst({
        where: eq(splits.isCurrent, true),
        with: {
            season: true,
        },
    })

    const history = await loadPeakHistory(player.id)
    const inCurrentSeason = (row: PeakRow) => row.splitId === null || (!!currentSplit && row.seasonId === currentSplit.seasonId)

    const peakSummaryByAccount = Object.fromEntries(
        accounts.map((account) => [
            account.id,
            {
                seasonPeak: toPeak(history.find((row) => row.summonerId === account.id && inCurrentSeason(row))),
                allTimePeak: toPeak(history.find((row) => row.summonerId === account.id)),
            },
        ]),
    )

    const seasonPeak = toPeak(history.find(inCurrentSeason))
    const allTimePeak = toPeak(history[0])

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
    return {
        games: 0,
        wins: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        cs: 0,
        vision: 0,
        gold: 0,
        damage: 0,
        teamKills: 0,
        teamGold: 0,
        minutes: 0,
    }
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

    const tournamentMap = new Map<
        string,
        {
            overviewPage: string
            tournament: string | null
            latest: number
            overall: StatAgg
            champions: Map<string, StatAgg>
        }
    >()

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

export async function getPlayers(filters: PlayerListFilters): Promise<CursorResponse<PlayerListRow<Date>>> {
    const limit = Number(filters.limit) || 20
    const cursor = decodeCursor(filters.cursor)

    const conditions = [visiblePlayerCondition()]

    if (filters.role) {
        conditions.push(eq(sql`LOWER(${players.role})`, filters.role.toLowerCase()))
    }
    if (filters.search) {
        conditions.push(playerFilter(filters.search))
    }
    if (filters.women) {
        conditions.push(eq(players.womenLeague, true))
    }
    if (cursor) {
        const keyset = or(lt(players.peakLp, cursor.value), and(eq(players.peakLp, cursor.value), lt(players.id, cursor.id)))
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

    const playerIds = playerRows.map((p) => p.id)

    const [teamData, natData] = await Promise.all([
        playerIds.length > 0
            ? db
                  .select()
                  .from(teams)
                  .where(inArray(teams.id, playerRows.map((p) => p.teamId).filter(Boolean) as number[]))
            : [],
        playerIds.length > 0 ? db.select().from(playerNationalities).where(inArray(playerNationalities.playerId, playerIds)) : [],
    ])

    const teamMap = new Map(teamData.map((t) => [t.id, t]))
    const natMap = new Map<number, { code: string }[]>()
    for (const n of natData) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push({ code: n.countryCode })
        natMap.set(n.playerId, arr)
    }

    const mapped = playerRows.map((p) => ({
        ...p,
        team: p.teamId ? (teamMap.get(p.teamId) ?? null) : null,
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

    const archived = (await loadPeakHistory(player.id)).filter((row) => row.splitId !== null)
    const seasonsById = new Map<
        number,
        {
            seasonId: number
            seasonName: string
            seasonOrder: number
            seasonPeak: PlayerPeak
            splits: Array<{ splitId: number; splitName: string; splitOrder: number; peak: PlayerPeak }>
        }
    >()

    for (const row of archived) {
        const season = seasonsById.get(row.seasonId!) ?? {
            seasonId: row.seasonId!,
            seasonName: row.seasonName!,
            seasonOrder: row.seasonOrder!,
            seasonPeak: toPeak(row),
            splits: [],
        }
        if (!season.splits.some((split) => split.splitId === row.splitId)) {
            season.splits.push({
                splitId: row.splitId!,
                splitName: row.splitName ?? `Split ${row.splitOrder}`,
                splitOrder: row.splitOrder!,
                peak: toPeak(row),
            })
        }
        seasonsById.set(row.seasonId!, season)
    }

    const seasonsList = [...seasonsById.values()]
        .sort((a, b) => a.seasonOrder - b.seasonOrder)
        .map((season) => ({
            ...season,
            splits: season.splits.sort((a, b) => a.splitOrder - b.splitOrder),
        }))
    const allTimePeak = toPeak(archived[0])

    return {
        playerId: player.id,
        playerSlug: player.slug,
        seasons: seasonsList,
        allTimePeak,
    }
}
