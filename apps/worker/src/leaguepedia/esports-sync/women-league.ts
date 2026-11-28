import { players } from '@prosbase/db'
import { and, inArray, isNull } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { z } from 'zod'

import type { EsportsSyncDeps } from './sync-deps.ts'

import { createLogger } from '../../runtime/logger.ts'
import { cargoText, cargoValue } from '../cargo.ts'

const log = createLogger('esports-sync-players')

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

const SINGLE_WOMEN_EVENT_MAX_TOURNAMENTS = 14

const tournamentPlayerRow = z.object({
    pageId: cargoValue,
    Role: cargoText,
    Tournament: cargoText,
})

export async function flagWomenLeaguePlayers({
    cargoExportAll,
    db,
}: Pick<EsportsSyncDeps, 'cargoExportAll' | 'db'>) {
    const playerIds = await findWomenLeaguePlayerIds(cargoExportAll)
    if (playerIds.length === 0) return

    const flagged = await db
        .update(players)
        .set({ womenLeague: true })
        .where(and(inArray(players.id, playerIds), isNull(players.womenLeague)))
        .returning({ id: players.id })
    log.info(
        { flagged: flagged.length, players: playerIds.length },
        `${playerIds.length} women's league players, ${flagged.length} newly flagged`
    )
}

export function selectWomenLeaguePlayerIds(
    womenCounts: Map<number, number>,
    totalCounts: Map<number, number>
) {
    return [...womenCounts]
        .filter(
            ([id, count]) =>
                count >= 2 ||
                (totalCounts.get(id) ?? Infinity) <=
                    SINGLE_WOMEN_EVENT_MAX_TOURNAMENTS
        )
        .map(([id]) => id)
}

function countPlayingTournaments(rows: z.infer<typeof tournamentPlayerRow>[]) {
    const tournaments = new Map<number, Set<null | string>>()
    for (const row of rows) {
        if (!row.pageId || !row.Role || row.Role.includes('Coach')) continue
        const id = Number(row.pageId)
        tournaments.set(
            id,
            (tournaments.get(id) ?? new Set()).add(row.Tournament)
        )
    }
    return new Map([...tournaments].map(([id, pages]) => [id, pages.size]))
}

async function findWomenLeaguePlayerIds(
    cargoExportAll: EsportsSyncDeps['cargoExportAll']
) {
    const tournamentPlayers = {
        fields: 'Players._pageID=pageId,TournamentPlayers.Role=Role,TournamentPlayers.OverviewPage=Tournament',
        joinOn: PLAYER_TOURNAMENT_JOIN,
        tables: 'TournamentPlayers,Tournaments,PlayerRedirects,Players',
    }
    const womenCounts = countPlayingTournaments(
        await cargoExportAll(
            {
                ...tournamentPlayers,
                where: `Tournaments.League IN (${WOMEN_LEAGUES.map(league => JSON.stringify(league)).join(',')})`,
            },
            tournamentPlayerRow
        )
    )

    const singleEventIds = [...womenCounts]
        .filter(([, count]) => count === 1)
        .map(([id]) => id)
    const totalCounts = new Map<number, number>()
    for (const ids of chunk(singleEventIds, WOMEN_LEAGUE_ID_CHUNK)) {
        const counts = countPlayingTournaments(
            await cargoExportAll(
                {
                    ...tournamentPlayers,
                    where: `Players._pageID IN (${ids.join(',')})`,
                },
                tournamentPlayerRow
            )
        )
        for (const [id, count] of counts) totalCounts.set(id, count)
    }

    return selectWomenLeaguePlayerIds(womenCounts, totalCounts)
}
