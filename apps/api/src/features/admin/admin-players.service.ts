import { db } from '@prosbase/db'
import { NotFoundError } from '../../lib/errors.ts'
import { summoners, players, teams, playerPentakillVideos, playerNationalities, playerSocialLinks } from '@prosbase/db/schema'
import { eq, like, desc, sql, and, or, asc, inArray, exists, not } from 'drizzle-orm'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'
import { playerFilter, parseRiotId } from '../../lib/search-filters.ts'
import { slugify } from '@prosbase/shared'
import { playerSourceCell } from './fandom.ts'
import { playerMatches, playerRelevance } from '../../lib/fuzzy-search.ts'
import type { ManualPlayerInput } from './admin-schemas.ts'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

interface PlayerListFilters {
    search?: string
    source?: string
    accounts?: string
}

interface Page {
    limit: number
    offset: number
}

// The dashboard's player picker: the shared filter plus the global search's fuzzy match.
function playerSearchCondition(search: string) {
    return or(playerFilter(search), playerMatches(parseRiotId(search.trim()).name))
}

// Serialises manual player writes: the next id is min(id) - 1 and the slug is picked from
// the ones already taken, so two concurrent writers would otherwise choose the same values.
function lockManualPlayers(tx: Transaction) {
    return tx.execute(sql`select pg_advisory_xact_lock(hashtext('manual-players'))`)
}

async function buildUniquePlayerSlug(tx: Transaction, baseName: string, excludePlayerId?: number) {
    const baseSlug = slugify(baseName) || 'player'
    const existing = await tx.query.players.findMany({
        where: like(players.slug, `${baseSlug}%`),
        columns: { id: true, slug: true },
    })

    const taken = new Set(existing.filter((row) => row.id !== excludePlayerId).map((row) => row.slug))

    if (!taken.has(baseSlug)) return baseSlug

    let suffix = 1
    while (taken.has(`${baseSlug}-${suffix}`)) {
        suffix++
    }

    return `${baseSlug}-${suffix}`
}

async function syncPlayerRelations(tx: Transaction, playerId: number, data: Pick<ManualPlayerInput, 'nationalities' | 'socialLinks'>) {
    await tx.delete(playerNationalities).where(eq(playerNationalities.playerId, playerId))
    await tx.delete(playerSocialLinks).where(eq(playerSocialLinks.playerId, playerId))

    const nationalityValues = [
        ...new Set((data.nationalities ?? []).map((value) => value.trim().toUpperCase()).filter((value) => /^[A-Z]{2}$/.test(value))),
    ]

    if (nationalityValues.length > 0) {
        await tx.insert(playerNationalities).values(nationalityValues.map((countryCode) => ({ playerId, countryCode })))
    }

    const socialValues = (data.socialLinks ?? [])
        .map((entry) => ({
            playerId,
            platform: entry.platform.trim().toUpperCase(),
            link: entry.link.trim(),
        }))
        .filter((entry) => entry.platform && entry.link)

    if (socialValues.length > 0) {
        await tx.insert(playerSocialLinks).values(socialValues)
    }
}

function findManualPlayer(id: number) {
    return db.query.players.findFirst({
        where: and(eq(players.id, id), eq(players.source, 'manual')),
        columns: { id: true },
    })
}

export function searchPlayers({ search, source, limit }: { search?: string; source?: string; limit: number }) {
    const conditions = []

    if (search) {
        const cond = playerSearchCondition(search)
        if (cond) conditions.push(cond)
    }

    if (source === 'manual' || source === 'fandom') {
        conditions.push(eq(players.source, source))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    return db.query.players.findMany({
        where: whereClause,
        orderBy: search ? playerRelevance(parseRiotId(search.trim()).name) : undefined,
        columns: {
            id: true,
            rosterName: true,
            photo: true,
            slug: true,
        },
        with: {
            team: {
                columns: { name: true, logo: true },
            },
        },
        limit,
    })
}

function playerListWhere(query: PlayerListFilters) {
    const conditions = []
    const source = query.source ?? 'manual'
    const hasAccounts = exists(db.select({ id: summoners.id }).from(summoners).where(eq(summoners.playerId, players.id)))

    if (source === 'manual' || source === 'fandom') conditions.push(eq(players.source, source))
    if (query.accounts === 'with') conditions.push(hasAccounts)
    if (query.accounts === 'without') conditions.push(not(hasAccounts))
    if (query.search) conditions.push(playerFilter(query.search))

    return conditions.length > 0 ? and(...conditions) : undefined
}

export async function exportPlayers(filters: PlayerListFilters) {
    const rows = await db
        .select({
            id: players.id,
            rosterName: players.rosterName,
            realName: players.realName,
            slug: players.slug,
            source: players.source,
            role: players.role,
            team: teams.name,
            countries: sql<string>`(select string_agg(${playerNationalities.countryCode}, ', ') from ${playerNationalities} where ${playerNationalities.playerId} = ${players.id})`,
            accounts: sql<number>`(select count(*)::int from ${summoners} where ${summoners.playerId} = ${players.id})`,
            peakRank: players.peakRank,
            peakLeaguePoints: players.peakLeaguePoints,
            peakRegion: players.peakRegion,
        })
        .from(players)
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(playerListWhere(filters))
        .orderBy(desc(players.peakLp), asc(players.slug))

    return rows.map(({ id, source, ...row }) => ({ ...row, source: playerSourceCell(source, id) }))
}

export async function listManualPlayers(filters: PlayerListFilters, { limit, offset }: Page) {
    const whereClause = playerListWhere(filters)

    const [data, countResult] = await Promise.all([
        db.query.players.findMany({
            where: whereClause,
            with: {
                team: {
                    columns: { id: true, name: true, logo: true },
                },
                nationalities: true,
                socialLinks: true,
            },
            limit,
            offset,
            orderBy: [desc(players.createdAt)],
        }),
        db
            .select({ count: sql<number>`count(*)` })
            .from(players)
            .where(whereClause),
    ])

    const playerIds = data.map((player) => player.id)
    const linkedSummoners =
        playerIds.length > 0
            ? await db.query.summoners.findMany({
                  where: inArray(summoners.playerId, playerIds),
                  columns: {
                      id: true,
                      gameName: true,
                      tagLine: true,
                      region: true,
                      playerId: true,
                  },
                  orderBy: [asc(summoners.gameName), asc(summoners.tagLine)],
              })
            : []

    return {
        data: data.map((player) => ({
            ...player,
            summoners: linkedSummoners.filter((summoner) => summoner.playerId === player.id),
        })),
        total: Number(countResult[0]?.count ?? 0),
    }
}

export async function createManualPlayer(input: ManualPlayerInput) {
    const created = await db.transaction(async (tx) => {
        await lockManualPlayers(tx)
        const nextManualId = await tx
            .select({ nextId: sql<number>`coalesce(min(${players.id}), 0) - 1` })
            .from(players)
            .where(sql`${players.id} < 0`)
        const id = Number(nextManualId[0]?.nextId ?? -1)
        const slug = await buildUniquePlayerSlug(tx, input.rosterName)

        const [player] = await tx
            .insert(players)
            .values({
                id,
                source: 'manual',
                rosterName: input.rosterName,
                realName: input.realName?.trim() || null,
                slug,
                role: input.role?.trim().toUpperCase() || null,
                teamId: input.teamId ?? null,
                birthdate: input.birthdate || null,
                photo: input.photo?.trim() || null,
                updatedAt: new Date(),
            })
            .returning()
        if (!player) throw new Error('Manual player insert returned no row')

        await syncPlayerRelations(tx, player.id, input)

        const summonerIds = [...new Set((input.summonerIds ?? []).filter(Boolean))]
        if (summonerIds.length > 0) {
            await tx.update(summoners).set({ playerId: player.id, updatedAt: new Date() }).where(inArray(summoners.id, summonerIds))
        }

        return player
    })

    await invalidatePlayerCaches()
    return created
}

export async function updateManualPlayer(id: number, input: ManualPlayerInput) {
    if (!(await findManualPlayer(id))) throw new NotFoundError('Manual player not found')

    const updated = await db.transaction(async (tx) => {
        await lockManualPlayers(tx)
        const slug = await buildUniquePlayerSlug(tx, input.rosterName, id)

        const [player] = await tx
            .update(players)
            .set({
                rosterName: input.rosterName,
                realName: input.realName?.trim() || null,
                slug,
                role: input.role?.trim().toUpperCase() || null,
                teamId: input.teamId ?? null,
                birthdate: input.birthdate || null,
                photo: input.photo?.trim() || null,
                updatedAt: new Date(),
            })
            .where(and(eq(players.id, id), eq(players.source, 'manual')))
            .returning()

        const currentlyAssigned = await tx.query.summoners.findMany({
            where: eq(summoners.playerId, id),
            columns: { id: true },
        })

        const nextSummonerIds = [...new Set((input.summonerIds ?? []).filter(Boolean))]
        const currentSummonerIds = currentlyAssigned.map((summoner) => summoner.id)

        if (currentSummonerIds.length > 0) {
            await tx.update(summoners).set({ playerId: null, updatedAt: new Date() }).where(inArray(summoners.id, currentSummonerIds))
        }

        if (nextSummonerIds.length > 0) {
            await tx.update(summoners).set({ playerId: id, updatedAt: new Date() }).where(inArray(summoners.id, nextSummonerIds))
        }

        await syncPlayerRelations(tx, id, input)

        return player
    })

    await invalidatePlayerCaches()
    if (!updated) throw new NotFoundError('Manual player not found')
    return updated
}

export async function deleteManualPlayer(id: number) {
    if (!(await findManualPlayer(id))) throw new NotFoundError('Manual player not found')

    await db.transaction(async (tx) => {
        await tx.update(summoners).set({ playerId: null, updatedAt: new Date() }).where(eq(summoners.playerId, id))
        await tx.delete(players).where(and(eq(players.id, id), eq(players.source, 'manual')))
    })

    await invalidatePlayerCaches()
}

export async function setWomenLeague(id: number, womenLeague: boolean) {
    const [player] = await db
        .update(players)
        .set({ womenLeague, updatedAt: new Date() })
        .where(eq(players.id, id))
        .returning({ id: players.id, womenLeague: players.womenLeague })

    if (!player) throw new NotFoundError('Player not found')
    await invalidatePlayerCaches()
    return player
}

// A video the target already has would violate the unique (player, champion, url) index and
// abort the merge; the manual player's copy is left to be deleted with it instead.
async function movePentakillVideos(tx: Transaction, fromPlayerId: number, toPlayerId: number) {
    const videos = await tx
        .select({
            id: playerPentakillVideos.id,
            playerId: playerPentakillVideos.playerId,
            championId: playerPentakillVideos.championId,
            url: playerPentakillVideos.url,
        })
        .from(playerPentakillVideos)
        .where(inArray(playerPentakillVideos.playerId, [fromPlayerId, toPlayerId]))

    const videoKey = (video: { championId: number; url: string }) => `${video.championId} ${video.url}`
    const targetHas = new Set(videos.filter((video) => video.playerId === toPlayerId).map(videoKey))
    const movable = videos.filter((video) => video.playerId === fromPlayerId && !targetHas.has(videoKey(video))).map((video) => video.id)
    if (movable.length === 0) return

    await tx
        .update(playerPentakillVideos)
        .set({ playerId: toPlayerId, updatedAt: new Date() })
        .where(inArray(playerPentakillVideos.id, movable))
}

export async function mergeManualPlayer(manualPlayerId: number, targetPlayerId: number) {
    const manualPlayer = await db.query.players.findFirst({
        where: and(eq(players.id, manualPlayerId), eq(players.source, 'manual')),
        columns: { id: true, slug: true, rosterName: true },
    })

    const targetPlayer = await db.query.players.findFirst({
        where: and(eq(players.id, targetPlayerId), eq(players.source, 'fandom')),
        columns: { id: true, slug: true, rosterName: true },
    })

    if (!manualPlayer) throw new NotFoundError('Manual player not found')
    if (!targetPlayer) throw new NotFoundError('Target fandom player not found')

    await db.transaction(async (tx) => {
        await tx.update(summoners).set({ playerId: targetPlayer.id, updatedAt: new Date() }).where(eq(summoners.playerId, manualPlayer.id))

        await movePentakillVideos(tx, manualPlayer.id, targetPlayer.id)

        // Leaguepedia keeps its own values: only platforms and countries it lacks are carried over.
        await tx.execute(sql`
            INSERT INTO ${playerSocialLinks} (player_id, platform, link)
            SELECT ${targetPlayer.id}, platform, link FROM ${playerSocialLinks} WHERE player_id = ${manualPlayer.id}
            ON CONFLICT (player_id, platform) DO NOTHING
        `)
        await tx.execute(sql`
            INSERT INTO ${playerNationalities} (player_id, country_code)
            SELECT ${targetPlayer.id}, country_code FROM ${playerNationalities} WHERE player_id = ${manualPlayer.id}
            ON CONFLICT (player_id, country_code) DO NOTHING
        `)
        await tx
            .update(players)
            .set({
                womenLeague: sql`coalesce(${players.womenLeague}, (select women_league from ${players} where id = ${manualPlayer.id}))`,
            })
            .where(eq(players.id, targetPlayer.id))

        await tx.delete(players).where(eq(players.id, manualPlayer.id))
    })

    await invalidatePlayerCaches()
}
