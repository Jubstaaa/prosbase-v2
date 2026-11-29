import {
    db,
    playerNationalities,
    players,
    summoners,
    teams,
} from '@prosbase/db'
import { and, asc, desc, eq, exists, inArray, not, sql } from 'drizzle-orm'

import { parseRiotId, playerFilter } from '../../lib/sql/search-filters.ts'
import { playerRelevance } from '../../lib/sql/trigram.ts'
import { withPuuid } from './admin-summoners.service.ts'
import { playerSourceCell } from './fandom.ts'

export interface PlayerListFilters {
    accounts?: string | undefined
    search?: string | undefined
    source?: string | undefined
}

interface Page {
    limit: number
    offset: number
}

export async function exportPlayers(filters: PlayerListFilters) {
    const rows = await db
        .select({
            accounts: sql<number>`(select count(*)::int from ${summoners} where ${summoners.playerId} = ${players.id})`,
            countries: sql<string>`(select string_agg(${playerNationalities.countryCode}, ', ') from ${playerNationalities} where ${playerNationalities.playerId} = ${players.id})`,
            id: players.id,
            peakLeaguePoints: players.peakLeaguePoints,
            peakRank: players.peakRank,
            peakRegion: players.peakRegion,
            realName: players.realName,
            role: players.role,
            rosterName: players.rosterName,
            slug: players.slug,
            source: players.source,
            team: teams.name,
        })
        .from(players)
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(playerListWhere(filters))
        .orderBy(desc(players.peakLp), asc(players.slug))

    return rows.map(({ id, source, ...row }) => ({
        ...row,
        source: playerSourceCell(source, id),
    }))
}

export async function listManualPlayers(
    filters: PlayerListFilters,
    { limit, offset }: Page
) {
    const whereClause = playerListWhere(filters)

    const [data, countResult] = await Promise.all([
        db.query.players.findMany({
            limit,
            offset,
            orderBy: [desc(players.createdAt)],
            where: whereClause,
            with: {
                nationalities: true,
                socialLinks: true,
                team: {
                    columns: { id: true, logo: true, name: true },
                },
            },
        }),
        db
            .select({ count: sql<string>`count(*)` })
            .from(players)
            .where(whereClause),
    ])

    const playerIds = data.map(player => player.id)
    const linkedSummoners =
        playerIds.length > 0
            ? await db.query.summoners.findMany({
                  columns: {
                      gameName: true,
                      id: true,
                      playerId: true,
                      region: true,
                      tagLine: true,
                  },
                  orderBy: [asc(summoners.gameName), asc(summoners.tagLine)],
                  where: inArray(summoners.playerId, playerIds),
              })
            : []

    return {
        data: data.map(player => ({
            ...player,
            summoners: linkedSummoners
                .filter(summoner => summoner.playerId === player.id)
                .map(withPuuid),
        })),
        total: Number(countResult[0]?.count ?? 0),
    }
}

export function searchPlayers({
    limit,
    search,
    source,
}: {
    limit: number
    search?: string | undefined
    source?: string | undefined
}) {
    const conditions = []

    if (search) {
        conditions.push(playerFilter(search))
    }

    if (source === 'manual' || source === 'fandom') {
        conditions.push(eq(players.source, source))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    return db.query.players.findMany({
        columns: {
            id: true,
            photo: true,
            rosterName: true,
            slug: true,
        },
        limit,
        orderBy: search
            ? playerRelevance(parseRiotId(search.trim()).name)
            : undefined,
        where: whereClause,
        with: {
            team: {
                columns: { logo: true, name: true },
            },
        },
    })
}

function playerListWhere(query: PlayerListFilters) {
    const conditions = []
    const source = query.source ?? 'manual'
    const hasAccounts = exists(
        db
            .select({ id: summoners.id })
            .from(summoners)
            .where(eq(summoners.playerId, players.id))
    )

    if (source === 'manual' || source === 'fandom')
        conditions.push(eq(players.source, source))
    if (query.accounts === 'with') conditions.push(hasAccounts)
    if (query.accounts === 'without') conditions.push(not(hasAccounts))
    if (query.search) conditions.push(playerFilter(query.search))

    return conditions.length > 0 ? and(...conditions) : undefined
}
