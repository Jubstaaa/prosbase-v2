import {
    db,
    deletedSummoners,
    linkEarlierMatches,
    players,
    summoners,
} from '@prosbase/db'
import {
    getAccountByRiotId,
    getActiveRegion,
    getLeagueEntriesByPuuid,
    getSummonerByPuuid,
    isRiotNotFound,
} from '@prosbase/riot-api'
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'

import type { SummonerCreateInput } from './admin-schemas.ts'

import {
    ConflictError,
    DomainError,
    NotFoundError,
    UpstreamError,
} from '../../lib/errors.ts'
import { prefixPattern } from '../../lib/sql/like-pattern.ts'
import {
    parseRiotId,
    playerFilter,
    summonerFilter,
} from '../../lib/sql/search-filters.ts'
import { createLogger } from '../../logger.ts'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'

const log = createLogger('admin')

interface Page {
    limit: number
    offset: number
}

interface SummonerListFilters {
    region?: string | undefined
    search?: string | undefined
    unassigned?: boolean | undefined
}

export async function assignSummoner(puuid: string, playerId: null | number) {
    const [updated] = await db
        .update(summoners)
        .set({ playerId, updatedAt: new Date() })
        .where(eq(summoners.id, puuid))
        .returning()

    if (!updated) throw new NotFoundError('Summoner not found')
    await invalidatePlayerCaches()
    return withPuuid(updated)
}

export async function createSummoner(input: SummonerCreateInput) {
    const existing = await findSummonerWithPlayer(input.puuid)
    if (existing)
        throw new ConflictError(alreadyAddedMessage(existing), {
            details: { summoner: existing },
        })

    const [created] = await db
        .insert(summoners)
        .values({
            gameName: input.gameName,
            id: input.puuid,
            leaguePoints: input.leaguePoints,
            losses: input.losses,
            peakedLp: input.leaguePoints,
            peakedRank: input.rank,
            profileIcon: input.profileIcon,
            rank: input.rank,
            region: input.region,
            summonerLevel: input.summonerLevel,
            tagLine: input.tagLine,
            wins: input.wins,
        })
        .returning()

    await linkEarlierMatches(db, [input.puuid])
    await invalidatePlayerCaches()
    return created && withPuuid(created)
}

export function exportSummoners(filters: SummonerListFilters) {
    const { orderBy, where } = summonerListQuery(filters)

    return db
        .select({
            gameName: summoners.gameName,
            leaguePoints: summoners.leaguePoints,
            losses: summoners.losses,
            peakedLp: summoners.peakedLp,
            peakedRank: summoners.peakedRank,
            player: players.rosterName,
            playerSlug: players.slug,
            rank: summoners.rank,
            region: summoners.region,
            tagLine: summoners.tagLine,
            updatedAt: summoners.updatedAt,
            wins: summoners.wins,
        })
        .from(summoners)
        .leftJoin(players, eq(summoners.playerId, players.id))
        .where(where)
        .orderBy(...orderBy)
}

export async function listSummoners(
    filters: SummonerListFilters,
    { limit, offset }: Page
) {
    const { orderBy, where } = summonerListQuery(filters)

    const [data, countResult] = await Promise.all([
        db.query.summoners.findMany({
            limit,
            offset,
            orderBy,
            where,
            with: { player: true },
        }),
        db
            .select({ count: sql<string>`count(*)` })
            .from(summoners)
            .where(where),
    ])

    return {
        data: data.map(withPuuid),
        total: Number(countResult[0]?.count ?? 0),
    }
}

export async function lookupRiotSummoner(
    gameName: string,
    tagLine: string,
    region: string
) {
    try {
        return await fetchRiotSummoner(gameName, tagLine, region)
    } catch (error) {
        if (error instanceof DomainError) throw error
        if (!isRiotNotFound(error)) {
            throw new UpstreamError('Riot API error, try again', {
                cause: error,
                context: { gameName, region, tagLine },
                logMessage: 'Fetch summoner failed',
            })
        }
        log.warn(
            { gameName, region, tagLine },
            'Fetch summoner: no such Riot account'
        )
        throw new NotFoundError(
            `No Riot account named ${gameName}#${tagLine}`,
            { cause: error }
        )
    }
}

export function withPuuid<T extends { id: string }>(summoner: T) {
    return { ...summoner, puuid: summoner.id }
}

function alreadyAddedMessage(summoner: {
    gameName: string
    player: null | { rosterName: null | string; slug: string }
    region: string
    tagLine: string
}) {
    const account = `${summoner.gameName}#${summoner.tagLine} (${summoner.region})`
    return summoner.player
        ? `${account} is already added and assigned to ${summoner.player.rosterName ?? summoner.player.slug} (/player/${summoner.player.slug})`
        : `${account} is already added but not assigned to a player; find it in the list below and assign it`
}

async function fetchRiotSummoner(
    gameName: string,
    tagLine: string,
    region: string
) {
    const account = await getAccountByRiotId(gameName, tagLine, region)

    const existing = await findSummonerWithPlayer(account.puuid)
    if (existing) throw new ConflictError(alreadyAddedMessage(existing))

    const activeRegion =
        (await getActiveRegion(account.puuid, region)) ?? region.toUpperCase()
    const [summoner, leagueEntries] = await Promise.all([
        getSummonerByPuuid(account.puuid, activeRegion),
        getLeagueEntriesByPuuid(account.puuid, activeRegion),
    ])

    const soloQueue = leagueEntries.find(e => e.queueType === 'RANKED_SOLO_5x5')

    return {
        gameName: account.gameName,
        leaguePoints: soloQueue?.leaguePoints ?? 0,
        losses: soloQueue?.losses ?? 0,
        profileIcon: summoner.profileIconId,
        puuid: account.puuid,
        rank: soloQueue ? `${soloQueue.tier} ${soloQueue.rank}` : null,
        region: activeRegion,
        summonerLevel: summoner.summonerLevel,
        tagLine: account.tagLine,
        wins: soloQueue?.wins ?? 0,
    }
}

function findSummonerWithPlayer(puuid: string) {
    return db.query.summoners.findFirst({
        where: eq(summoners.id, puuid),
        with: { player: { columns: { rosterName: true, slug: true } } },
    })
}

function summonerListQuery(query: SummonerListFilters) {
    const conditions = []
    const search =
        query.search && query.search !== 'undefined' && query.search !== 'null'
            ? query.search
            : undefined

    if (query.unassigned) conditions.push(isNull(summoners.playerId))
    if (query.region)
        conditions.push(eq(summoners.region, query.region.toUpperCase()))

    if (search) {
        const byPlayer = inArray(
            summoners.playerId,
            db
                .select({ id: players.id })
                .from(players)
                .where(playerFilter(search))
        )
        const combined = or(summonerFilter(search), byPlayer)
        if (combined) conditions.push(combined)
    }

    const name = search ? parseRiotId(search.trim()).name : null
    const orderBy = name
        ? [
              sql`(lower(${summoners.gameName}) = lower(${name})) desc`,
              sql`(${summoners.gameName} ILIKE ${prefixPattern(name)}) desc`,
              desc(summoners.leaguePoints),
          ]
        : [desc(summoners.leaguePoints)]

    return {
        orderBy,
        where: conditions.length > 0 ? and(...conditions) : undefined,
    }
}

const FOREIGN_KEY_VIOLATION = '23503'

export async function deleteSummoner(puuid: string) {
    try {
        await db.transaction(async tx => {
            const deleted = await tx
                .delete(summoners)
                .where(eq(summoners.id, puuid))
                .returning({ puuid: summoners.id })
            if (deleted.length === 0)
                throw new NotFoundError('Summoner not found')
            await tx
                .insert(deletedSummoners)
                .values({ puuid })
                .onConflictDoUpdate({
                    set: { deletedAt: sql`now()` },
                    target: deletedSummoners.puuid,
                })
        })
    } catch (error) {
        if (!isForeignKeyViolation(error)) throw error
        log.warn(
            { err: error, puuid },
            'Summoner delete blocked by a foreign key'
        )
        throw new ConflictError(
            'This summoner is still referenced by other records and cannot be deleted yet',
            { cause: error }
        )
    }

    await invalidatePlayerCaches()
}

export function isForeignKeyViolation(error: unknown): boolean {
    for (
        let current = error;
        typeof current === 'object' && current !== null;
        current = (current as { cause?: unknown }).cause
    ) {
        if ((current as { code?: unknown }).code === FOREIGN_KEY_VIOLATION)
            return true
    }
    return false
}
