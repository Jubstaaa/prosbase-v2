import { db, linkEarlierMatches } from '@prosbase/db'
import { summoners, players, deletedSummoners } from '@prosbase/db/schema'
import { eq, isNull, desc, sql, and, or, inArray } from 'drizzle-orm'
import { getAccountByRiotId, getActiveRegion, getSummonerByPuuid, getLeagueEntriesByPuuid } from '@prosbase/riot-api'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'
import { playerFilter, summonerFilter } from '../../lib/search-filters.ts'
import { prefixPattern } from '../../lib/like-pattern.ts'
import { parseRiotId } from '../search/search.service.ts'
import type { SummonerCreateInput } from './admin-schemas.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('admin')

interface SummonerListFilters {
    search?: string
    unassigned?: string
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

export function alreadyAddedMessage(summoner: {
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

export async function lookupRiotSummoner(gameName: string, tagLine: string, region: string) {
    const account = await getAccountByRiotId(gameName, tagLine, region)

    const existing = await findSummonerWithPlayer(account.puuid)
    if (existing) return { existing }

    // The region picked in the form may be stale after a transfer; Riot knows where
    // the account plays now, and summoner/league calls must go there.
    const activeRegion = (await getActiveRegion(account.puuid, region)) ?? region.toUpperCase()
    const [summoner, leagueEntries] = await Promise.all([
        getSummonerByPuuid(account.puuid, activeRegion),
        getLeagueEntriesByPuuid(account.puuid, activeRegion),
    ])

    const soloQueue = leagueEntries.find((e) => e.queueType === 'RANKED_SOLO_5x5')

    return {
        account: {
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
        },
    }
}

export async function createSummoner(input: SummonerCreateInput) {
    const existing = await findSummonerWithPlayer(input.puuid)
    if (existing) return { existing }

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
    return { created }
}

function summonerListQuery(query: SummonerListFilters) {
    const conditions = []
    const search = query.search && query.search !== 'undefined' && query.search !== 'null' ? query.search : undefined

    if (query.unassigned === 'true') conditions.push(isNull(summoners.playerId))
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

    return { data, total: Number(countResult[0]?.count ?? 0) }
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

export async function assignSummoner(id: string, playerId: number | null) {
    const [updated] = await db.update(summoners).set({ playerId, updatedAt: new Date() }).where(eq(summoners.id, id)).returning()

    if (updated) await invalidatePlayerCaches()
    return updated ?? null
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
export async function deleteSummoner(id: string): Promise<'deleted' | 'referenced'> {
    try {
        // Same transaction as the delete, so a blocked delete never leaves the account
        // hidden from ghost discovery while it still exists.
        await db.transaction(async (tx) => {
            await tx
                .insert(deletedSummoners)
                .values({ puuid: id })
                .onConflictDoUpdate({ target: deletedSummoners.puuid, set: { deletedAt: sql`now()` } })
            await tx.delete(summoners).where(eq(summoners.id, id))
        })
    } catch (error) {
        if (!isForeignKeyViolation(error)) throw error
        log.warn({ err: error, summonerId: id }, 'Summoner delete blocked by a foreign key')
        return 'referenced'
    }

    await invalidatePlayerCaches()
    return 'deleted'
}
