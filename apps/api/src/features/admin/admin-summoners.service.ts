import { db, linkEarlierMatches, summoners, players, deletedSummoners } from '@prosbase/db'
import { eq, isNull, desc, sql, and, or, inArray } from 'drizzle-orm'
import { getAccountByRiotId, getActiveRegion, getSummonerByPuuid, getLeagueEntriesByPuuid, isRiotNotFound } from '@prosbase/riot-api'
import { ConflictError, DomainError, NotFoundError, UpstreamError } from '../../lib/errors.ts'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'
import { playerFilter, summonerFilter, parseRiotId } from '../../lib/search-filters.ts'
import { prefixPattern } from '../../lib/like-pattern.ts'
import type { SummonerCreateInput } from './admin-schemas.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('admin')

interface SummonerListFilters {
    search?: string
    unassigned?: boolean
    region?: string
}

interface Page {
    limit: number
    offset: number
}

function findSummonerWithPlayer(puuid: string) {
    return db.query.summoners.findFirst({
        where: eq(summoners.id, puuid),
        with: { player: { columns: { rosterName: true, slug: true } } },
    })
}

function alreadyAddedMessage(summoner: {
    gameName: string
    tagLine: string
    region: string
    player: { rosterName: string | null; slug: string } | null
}) {
    const account = `${summoner.gameName}#${summoner.tagLine} (${summoner.region})`
    return summoner.player
        ? `${account} is already added and assigned to ${summoner.player.rosterName ?? summoner.player.slug} (/player/${summoner.player.slug})`
        : `${account} is already added but not assigned to a player; find it in the list below and assign it`
}

// Any failure of the lookup reads as Riot's, a 404 from any of its calls as "no such account".
export async function lookupRiotSummoner(gameName: string, tagLine: string, region: string) {
    try {
        return await fetchRiotSummoner(gameName, tagLine, region)
    } catch (error) {
        if (error instanceof DomainError) throw error
        if (!isRiotNotFound(error)) {
            throw new UpstreamError('Riot API error, try again', {
                cause: error,
                context: { gameName, tagLine, region },
                logMessage: 'Fetch summoner failed',
            })
        }
        log.warn({ gameName, tagLine, region }, 'Fetch summoner: no such Riot account')
        throw new NotFoundError(`No Riot account named ${gameName}#${tagLine}`, { cause: error })
    }
}

async function fetchRiotSummoner(gameName: string, tagLine: string, region: string) {
    const account = await getAccountByRiotId(gameName, tagLine, region)

    const existing = await findSummonerWithPlayer(account.puuid)
    if (existing) throw new ConflictError(alreadyAddedMessage(existing))

    // The region picked in the form may be stale after a transfer; Riot knows where
    // the account plays now, and summoner/league calls must go there.
    const activeRegion = (await getActiveRegion(account.puuid, region)) ?? region.toUpperCase()
    const [summoner, leagueEntries] = await Promise.all([
        getSummonerByPuuid(account.puuid, activeRegion),
        getLeagueEntriesByPuuid(account.puuid, activeRegion),
    ])

    const soloQueue = leagueEntries.find((e) => e.queueType === 'RANKED_SOLO_5x5')

    return {
        puuid: account.puuid,
        gameName: account.gameName,
        tagLine: account.tagLine,
        profileIcon: summoner.profileIconId,
        summonerLevel: summoner.summonerLevel,
        region: activeRegion,
        rank: soloQueue ? `${soloQueue.tier} ${soloQueue.rank}` : null,
        leaguePoints: soloQueue?.leaguePoints ?? 0,
        wins: soloQueue?.wins ?? 0,
        losses: soloQueue?.losses ?? 0,
    }
}

export async function createSummoner(input: SummonerCreateInput) {
    const existing = await findSummonerWithPlayer(input.puuid)
    if (existing) throw new ConflictError(alreadyAddedMessage(existing), { details: { summoner: existing } })

    const [created] = await db
        .insert(summoners)
        .values({
            id: input.puuid,
            gameName: input.gameName,
            tagLine: input.tagLine,
            profileIcon: input.profileIcon,
            summonerLevel: input.summonerLevel,
            region: input.region,
            rank: input.rank,
            leaguePoints: input.leaguePoints,
            wins: input.wins,
            losses: input.losses,
            peakedLp: input.leaguePoints,
            peakedRank: input.rank,
        })
        .returning()

    await linkEarlierMatches(db, [input.puuid])
    await invalidatePlayerCaches()
    return created && withPuuid(created)
}

// Requests name an account by `puuid`; responses still carry it as `id` for clients a
// release behind, until `id` is dropped (apps/api/README.md).
export function withPuuid<T extends { id: string }>(summoner: T) {
    return { ...summoner, puuid: summoner.id }
}

function summonerListQuery(query: SummonerListFilters) {
    const conditions = []
    const search = query.search && query.search !== 'undefined' && query.search !== 'null' ? query.search : undefined

    if (query.unassigned) conditions.push(isNull(summoners.playerId))
    if (query.region) conditions.push(eq(summoners.region, query.region.toUpperCase()))

    if (search) {
        const byPlayer = inArray(summoners.playerId, db.select({ id: players.id }).from(players).where(playerFilter(search)))
        conditions.push(or(summonerFilter(search), byPlayer)!)
    }

    // A short name matches thousands of accounts; exact and prefix hits must come
    // before LP or they land on page 5.
    const name = search ? parseRiotId(search.trim()).name : null
    const orderBy = name
        ? [
              sql`(lower(${summoners.gameName}) = lower(${name})) desc`,
              sql`(${summoners.gameName} ILIKE ${prefixPattern(name)}) desc`,
              desc(summoners.leaguePoints),
          ]
        : [desc(summoners.leaguePoints)]

    return { where: conditions.length > 0 ? and(...conditions) : undefined, orderBy }
}

export async function listSummoners(filters: SummonerListFilters, { limit, offset }: Page) {
    const { where, orderBy } = summonerListQuery(filters)

    const [data, countResult] = await Promise.all([
        db.query.summoners.findMany({
            where,
            with: { player: true },
            limit,
            offset,
            orderBy,
        }),
        db
            .select({ count: sql<number>`count(*)` })
            .from(summoners)
            .where(where),
    ])

    return { data: data.map(withPuuid), total: Number(countResult[0]?.count ?? 0) }
}

export function exportSummoners(filters: SummonerListFilters) {
    const { where, orderBy } = summonerListQuery(filters)

    return db
        .select({
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            region: summoners.region,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            peakedRank: summoners.peakedRank,
            peakedLp: summoners.peakedLp,
            player: players.rosterName,
            playerSlug: players.slug,
            updatedAt: summoners.updatedAt,
        })
        .from(summoners)
        .leftJoin(players, eq(summoners.playerId, players.id))
        .where(where)
        .orderBy(...orderBy)
}

export async function assignSummoner(puuid: string, playerId: number | null) {
    const [updated] = await db.update(summoners).set({ playerId, updatedAt: new Date() }).where(eq(summoners.id, puuid)).returning()

    if (!updated) throw new NotFoundError('Summoner not found')
    await invalidatePlayerCaches()
    return withPuuid(updated)
}

const FOREIGN_KEY_VIOLATION = '23503'

// drizzle wraps the driver's error, so the Postgres code is on the error or on its cause.
export function isForeignKeyViolation(error: unknown): boolean {
    for (let current = error; typeof current === 'object' && current !== null; current = (current as { cause?: unknown }).cause) {
        if ((current as { code?: unknown }).code === FOREIGN_KEY_VIOLATION) return true
    }
    return false
}

// Every table that references a summoner has a delete rule, so this is expected to succeed.
// A violation means a database the schema has not been pushed to yet, or a new table without
// a rule; the caller gets to say so instead of answering 500.
export async function deleteSummoner(puuid: string) {
    try {
        // Same transaction as the delete, so a blocked delete never leaves the account
        // hidden from ghost discovery while it still exists, and only a stored account
        // gets a tombstone.
        await db.transaction(async (tx) => {
            const deleted = await tx.delete(summoners).where(eq(summoners.id, puuid)).returning({ puuid: summoners.id })
            if (deleted.length === 0) throw new NotFoundError('Summoner not found')
            await tx
                .insert(deletedSummoners)
                .values({ puuid })
                .onConflictDoUpdate({ target: deletedSummoners.puuid, set: { deletedAt: sql`now()` } })
        })
    } catch (error) {
        if (!isForeignKeyViolation(error)) throw error
        log.warn({ err: error, puuid }, 'Summoner delete blocked by a foreign key')
        throw new ConflictError('This summoner is still referenced by other records and cannot be deleted yet', { cause: error })
    }

    await invalidatePlayerCaches()
}
