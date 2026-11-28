import { db, scoreboardPlayers } from '@prosbase/db'
import { eq } from 'drizzle-orm'

import { findVisiblePlayerId, playerNotFound } from './visibility.ts'

interface StatAgg {
    assists: number
    cs: number
    damage: number
    deaths: number
    games: number
    gold: number
    kills: number
    minutes: number
    teamGold: number
    teamKills: number
    vision: number
    wins: number
}

type StatRow = Pick<
    typeof scoreboardPlayers.$inferSelect,
    | 'assists'
    | 'cs'
    | 'damageToChampions'
    | 'deaths'
    | 'gameLengthMin'
    | 'gold'
    | 'kills'
    | 'teamGold'
    | 'teamKills'
    | 'visionScore'
    | 'win'
>

export async function getPlayerStatsBySlug(slug: string) {
    const playerId = await findVisiblePlayerId(slug)
    if (!playerId) throw playerNotFound()

    const rows = await db
        .select({
            assists: scoreboardPlayers.assists,
            champion: scoreboardPlayers.champion,
            cs: scoreboardPlayers.cs,
            damageToChampions: scoreboardPlayers.damageToChampions,
            deaths: scoreboardPlayers.deaths,
            gameLengthMin: scoreboardPlayers.gameLengthMin,
            gold: scoreboardPlayers.gold,
            kills: scoreboardPlayers.kills,
            overviewPage: scoreboardPlayers.overviewPage,
            playedAt: scoreboardPlayers.playedAt,
            teamGold: scoreboardPlayers.teamGold,
            teamKills: scoreboardPlayers.teamKills,
            tournament: scoreboardPlayers.tournament,
            visionScore: scoreboardPlayers.visionScore,
            win: scoreboardPlayers.win,
        })
        .from(scoreboardPlayers)
        .where(eq(scoreboardPlayers.playerId, playerId))

    if (rows.length === 0)
        return { career: null, playerId, slug, tournaments: [] }

    const tournamentMap = new Map<
        string,
        {
            champions: Map<string, StatAgg>
            latest: number
            overall: StatAgg
            overviewPage: string
            tournament: null | string
        }
    >()

    const careerOverall = newAgg()
    const careerChampions = new Map<string, StatAgg>()

    for (const row of rows) {
        const key = row.overviewPage
        let t = tournamentMap.get(key)
        if (!t) {
            t = {
                champions: new Map(),
                latest: 0,
                overall: newAgg(),
                overviewPage: key,
                tournament: row.tournament,
            }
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
        .map(t => ({
            champions: [...t.champions.entries()]
                .map(([champion, agg]) => ({ champion, ...finalizeAgg(agg) }))
                .sort((a, b) => b.games - a.games || b.winRate - a.winRate),
            overall: finalizeAgg(t.overall),
            overviewPage: t.overviewPage,
            tournament: t.tournament,
            year: t.latest ? new Date(t.latest).getFullYear() : null,
        }))

    const career = {
        champions: [...careerChampions.entries()]
            .map(([champion, agg]) => ({ champion, ...finalizeAgg(agg) }))
            .sort((a, b) => b.games - a.games || b.winRate - a.winRate),
        overall: finalizeAgg(careerOverall),
    }

    return { career, playerId, slug, tournaments }
}

function addToAgg(agg: StatAgg, row: StatRow) {
    agg.games += 1
    agg.wins += row.win ? 1 : 0
    agg.kills += row.kills
    agg.deaths += row.deaths
    agg.assists += row.assists
    agg.cs += row.cs
    agg.vision += row.visionScore
    agg.gold += row.gold
    agg.damage += row.damageToChampions
    agg.teamKills += row.teamKills
    agg.teamGold += row.teamGold
    agg.minutes += row.gameLengthMin ?? 0
}

function finalizeAgg(agg: StatAgg) {
    const g = agg.games || 1
    const perMin = (sum: number) => (agg.minutes > 0 ? sum / agg.minutes : 0)
    return {
        assists: agg.assists / g,
        cs: agg.cs / g,
        csPerMin: perMin(agg.cs),
        damage: agg.damage / g,
        damagePerMin: perMin(agg.damage),
        deaths: agg.deaths / g,
        games: agg.games,
        gold: agg.gold / g,
        goldPerMin: perMin(agg.gold),
        goldShare: agg.teamGold > 0 ? agg.gold / agg.teamGold : 0,
        kda:
            agg.deaths > 0
                ? (agg.kills + agg.assists) / agg.deaths
                : agg.kills + agg.assists,
        killParticipation:
            agg.teamKills > 0 ? (agg.kills + agg.assists) / agg.teamKills : 0,
        kills: agg.kills / g,
        killShare: agg.teamKills > 0 ? agg.kills / agg.teamKills : 0,
        losses: agg.games - agg.wins,
        totalAssists: agg.assists,
        totalCs: agg.cs,
        totalDamage: agg.damage,
        totalDeaths: agg.deaths,
        totalGold: agg.gold,
        totalKills: agg.kills,
        totalVision: agg.vision,
        visionPerMin: perMin(agg.vision),
        visionScore: agg.vision / g,
        winRate: agg.games > 0 ? agg.wins / agg.games : 0,
        wins: agg.wins,
    }
}

function newAgg(): StatAgg {
    return {
        assists: 0,
        cs: 0,
        damage: 0,
        deaths: 0,
        games: 0,
        gold: 0,
        kills: 0,
        minutes: 0,
        teamGold: 0,
        teamKills: 0,
        vision: 0,
        wins: 0,
    }
}
