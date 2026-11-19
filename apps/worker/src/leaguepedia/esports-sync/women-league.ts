import { players } from '@prosbase/db'
import { and, inArray, isNull } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { z } from 'zod'
import { cargoText, cargoValue } from '../cargo.ts'
import { createLogger } from '../../runtime/logger.ts'
import type { EsportsSyncDeps } from './sync-deps.ts'

const log = createLogger('esports-sync-players')

// Leaguepedia has no women's flag, so lolpros' "League for Women & Marginalized Gender"
// is rebuilt from the women-only circuits. Mixed events (Game'Her, CatGirls League) are left out.
const WOMEN_LEAGUES = [
    'League of Legends Game Changers',
    'LCS Game Changers',
    'Nova Series',
    'League Impact Series',
    'Equal Esports Cup',
    'Equal Esports Festival',
    'Coupe des Étoiles',
    'Storm Takeover',
    'PATHFINDERS',
    'Liga Valkyria',
    'DoomFire Valkyria',
    'Red DoomFire Valkyria',
    'GIRLGAMER Challenge',
    'GIRLGAMER Esports Festival',
    'Female Legends',
    'Female Esports League Elite',
    "Women's Esports League",
    'La Coupe Féminine',
    'Super Girl Gamer Pro',
    'Girls Power Championship',
    'LOL Ladies Battle',
    'HKXP Female Invitational',
    "Iron Forum Ladies' Night",
    'LongZhu Gaming Queen Invitational',
]

const PLAYER_TOURNAMENT_JOIN =
    'TournamentPlayers.OverviewPage=Tournaments.OverviewPage,TournamentPlayers.Link=PlayerRedirects.AllName,PlayerRedirects.OverviewPage=Players.OverviewPage'
const WOMEN_LEAGUE_ID_CHUNK = 100
// One women's event among this many tournaments reads as a stand-in or a wiki slip
// (Dragoon: 1 of 91), not a women's league player.
const SINGLE_WOMEN_EVENT_MAX_TOURNAMENTS = 14

const tournamentPlayerRow = z.object({ pageId: cargoValue, Role: cargoText, Tournament: cargoText })

function countPlayingTournaments(rows: z.infer<typeof tournamentPlayerRow>[]) {
    const tournaments = new Map<number, Set<string | null>>()
    for (const row of rows) {
        if (!row.pageId || !row.Role || row.Role.includes('Coach')) continue
        const id = Number(row.pageId)
        tournaments.set(id, (tournaments.get(id) ?? new Set()).add(row.Tournament))
    }
    return new Map([...tournaments].map(([id, pages]) => [id, pages.size]))
}

// A single women's event only counts for a player whose whole tournament history is
// known and short. An unknown total is no evidence either way, and the flag is sticky.
export function selectWomenLeaguePlayerIds(womenCounts: Map<number, number>, totalCounts: Map<number, number>) {
    return [...womenCounts]
        .filter(([id, count]) => count >= 2 || (totalCounts.get(id) ?? Infinity) <= SINGLE_WOMEN_EVENT_MAX_TOURNAMENTS)
        .map(([id]) => id)
}

async function findWomenLeaguePlayerIds(cargoExportAll: EsportsSyncDeps['cargoExportAll']) {
    const tournamentPlayers = {
        tables: 'TournamentPlayers,Tournaments,PlayerRedirects,Players',
        fields: 'Players._pageID=pageId,TournamentPlayers.Role=Role,TournamentPlayers.OverviewPage=Tournament',
        joinOn: PLAYER_TOURNAMENT_JOIN,
    }
    const womenCounts = countPlayingTournaments(
        await cargoExportAll(
            { ...tournamentPlayers, where: `Tournaments.League IN (${WOMEN_LEAGUES.map((league) => JSON.stringify(league)).join(',')})` },
            tournamentPlayerRow,
        ),
    )

    const singleEventIds = [...womenCounts].filter(([, count]) => count === 1).map(([id]) => id)
    const totalCounts = new Map<number, number>()
    for (const ids of chunk(singleEventIds, WOMEN_LEAGUE_ID_CHUNK)) {
        const counts = countPlayingTournaments(
            await cargoExportAll({ ...tournamentPlayers, where: `Players._pageID IN (${ids.join(',')})` }, tournamentPlayerRow),
        )
        for (const [id, count] of counts) totalCounts.set(id, count)
    }

    return selectWomenLeaguePlayerIds(womenCounts, totalCounts)
}

// Only fills players nobody has decided on yet, so a dashboard override survives every sync.
export async function flagWomenLeaguePlayers({ db, cargoExportAll }: Pick<EsportsSyncDeps, 'db' | 'cargoExportAll'>) {
    const playerIds = await findWomenLeaguePlayerIds(cargoExportAll)
    if (playerIds.length === 0) return

    const flagged = await db
        .update(players)
        .set({ womenLeague: true })
        .where(and(inArray(players.id, playerIds), isNull(players.womenLeague)))
        .returning({ id: players.id })
    log.info(
        { players: playerIds.length, flagged: flagged.length },
        `${playerIds.length} women's league players, ${flagged.length} newly flagged`,
    )
}
