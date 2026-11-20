import { db, scoreboardPlayers } from '@prosbase/db'
import { eq } from 'drizzle-orm'
import { findVisiblePlayerId, playerNotFound } from './visibility.ts'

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

type StatRow = Pick<
    typeof scoreboardPlayers.$inferSelect,
    | 'win'
    | 'kills'
    | 'deaths'
    | 'assists'
    | 'cs'
    | 'visionScore'
    | 'gold'
    | 'damageToChampions'
    | 'teamKills'
    | 'teamGold'
    | 'gameLengthMin'
>

function addToAgg(agg: StatAgg, row: StatRow) {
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
    if (!playerId) throw playerNotFound()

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
