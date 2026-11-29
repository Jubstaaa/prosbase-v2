import {
    db,
    playerNationalities,
    playerPentakillVideos,
    players,
    playerSocialLinks,
    summoners,
    teams,
} from '@prosbase/db'
import { slugify } from '@prosbase/shared/slug'
import {
    and,
    asc,
    desc,
    eq,
    exists,
    inArray,
    like,
    not,
    sql,
} from 'drizzle-orm'

import type { ManualPlayerInput } from './admin-schemas.ts'

import { NotFoundError } from '../../lib/errors.ts'
import { playerRelevance } from '../../lib/fuzzy-search.ts'
import { parseRiotId, playerFilter } from '../../lib/search-filters.ts'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'
import { withPuuid } from './admin-summoners.service.ts'
import { playerSourceCell } from './fandom.ts'

interface Page {
    limit: number
    offset: number
}

interface PlayerListFilters {
    accounts?: string | undefined
    search?: string | undefined
    source?: string | undefined
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export async function createManualPlayer(input: ManualPlayerInput) {
    const created = await db.transaction(async tx => {
        await lockManualPlayers(tx)
        const nextManualId = await tx
            .select({
                nextId: sql<
                    number | string
                >`coalesce(min(${players.id}), 0) - 1`,
            })
            .from(players)
            .where(sql`${players.id} < 0`)
        const id = Number(nextManualId[0]?.nextId ?? -1)
        const slug = await buildUniquePlayerSlug(tx, input.rosterName)

        const [player] = await tx
            .insert(players)
            .values({
                ...manualPlayerFields(input, slug),
                id,
                source: 'manual',
            })
            .returning()
        if (!player) throw new Error('Manual player insert returned no row')

        await syncPlayerRelations(tx, player.id, input)

        const puuids = distinctPuuids(input.puuids ?? [])
        if (puuids.length > 0) {
            await tx
                .update(summoners)
                .set({ playerId: player.id, updatedAt: new Date() })
                .where(inArray(summoners.id, puuids))
        }

        return player
    })

    await invalidatePlayerCaches()
    return created
}

export async function deleteManualPlayer(id: number) {
    if (!(await findManualPlayer(id)))
        throw new NotFoundError('Manual player not found')

    await db.transaction(async tx => {
        await tx
            .update(summoners)
            .set({ playerId: null, updatedAt: new Date() })
            .where(eq(summoners.playerId, id))
        await tx
            .delete(players)
            .where(and(eq(players.id, id), eq(players.source, 'manual')))
    })

    await invalidatePlayerCaches()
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

export async function mergeManualPlayer(
    manualPlayerId: number,
    targetPlayerId: number
) {
    const manualPlayer = await db.query.players.findFirst({
        columns: { id: true, rosterName: true, slug: true },
        where: and(
            eq(players.id, manualPlayerId),
            eq(players.source, 'manual')
        ),
    })

    const targetPlayer = await db.query.players.findFirst({
        columns: { id: true, rosterName: true, slug: true },
        where: and(
            eq(players.id, targetPlayerId),
            eq(players.source, 'fandom')
        ),
    })

    if (!manualPlayer) throw new NotFoundError('Manual player not found')
    if (!targetPlayer) throw new NotFoundError('Target fandom player not found')

    await db.transaction(async tx => {
        await tx
            .update(summoners)
            .set({ playerId: targetPlayer.id, updatedAt: new Date() })
            .where(eq(summoners.playerId, manualPlayer.id))

        await movePentakillVideos(tx, manualPlayer.id, targetPlayer.id)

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

export async function setWomenLeague(id: number, womenLeague: boolean) {
    const [player] = await db
        .update(players)
        .set({ updatedAt: new Date(), womenLeague })
        .where(eq(players.id, id))
        .returning({ id: players.id, womenLeague: players.womenLeague })

    if (!player) throw new NotFoundError('Player not found')
    await invalidatePlayerCaches()
    return player
}

export async function updateManualPlayer(id: number, input: ManualPlayerInput) {
    if (!(await findManualPlayer(id)))
        throw new NotFoundError('Manual player not found')

    const updated = await db.transaction(async tx => {
        await lockManualPlayers(tx)
        const slug = await buildUniquePlayerSlug(tx, input.rosterName, id)

        const [player] = await tx
            .update(players)
            .set(manualPlayerFields(input, slug))
            .where(and(eq(players.id, id), eq(players.source, 'manual')))
            .returning()

        if (input.puuids)
            await replaceAccounts(tx, id, distinctPuuids(input.puuids))

        await syncPlayerRelations(tx, id, input)

        return player
    })

    await invalidatePlayerCaches()
    if (!updated) throw new NotFoundError('Manual player not found')
    return updated
}

async function buildUniquePlayerSlug(
    tx: Transaction,
    baseName: string,
    excludePlayerId?: number
) {
    const baseSlug = slugify(baseName) || 'player'
    const existing = await tx.query.players.findMany({
        columns: { id: true, slug: true },
        where: like(players.slug, `${baseSlug}%`),
    })

    const taken = new Set(
        existing.filter(row => row.id !== excludePlayerId).map(row => row.slug)
    )

    if (!taken.has(baseSlug)) return baseSlug

    let suffix = 1
    while (taken.has(`${baseSlug}-${suffix}`)) {
        suffix++
    }

    return `${baseSlug}-${suffix}`
}

function distinctPuuids(puuids: string[]) {
    return [...new Set(puuids.filter(Boolean))]
}

function findManualPlayer(id: number) {
    return db.query.players.findFirst({
        columns: { id: true },
        where: and(eq(players.id, id), eq(players.source, 'manual')),
    })
}

function lockManualPlayers(tx: Transaction) {
    return tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('manual-players'))`
    )
}

function manualPlayerFields(input: ManualPlayerInput, slug: string) {
    return {
        birthdate: input.birthdate || null,
        photo: input.photo?.trim() || null,
        realName: input.realName?.trim() || null,
        role: input.role?.trim().toUpperCase() || null,
        rosterName: input.rosterName,
        slug,
        teamId: input.teamId ?? null,
        updatedAt: new Date(),
    }
}

async function movePentakillVideos(
    tx: Transaction,
    fromPlayerId: number,
    toPlayerId: number
) {
    const videos = await tx
        .select({
            championId: playerPentakillVideos.championId,
            id: playerPentakillVideos.id,
            playerId: playerPentakillVideos.playerId,
            url: playerPentakillVideos.url,
        })
        .from(playerPentakillVideos)
        .where(
            inArray(playerPentakillVideos.playerId, [fromPlayerId, toPlayerId])
        )

    const videoKey = (video: { championId: number; url: string }) =>
        `${video.championId} ${video.url}`
    const targetHas = new Set(
        videos.filter(video => video.playerId === toPlayerId).map(videoKey)
    )
    const movable = videos
        .filter(
            video =>
                video.playerId === fromPlayerId &&
                !targetHas.has(videoKey(video))
        )
        .map(video => video.id)
    if (movable.length === 0) return

    await tx
        .update(playerPentakillVideos)
        .set({ playerId: toPlayerId, updatedAt: new Date() })
        .where(inArray(playerPentakillVideos.id, movable))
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

async function replaceAccounts(
    tx: Transaction,
    playerId: number,
    puuids: string[]
) {
    const currentlyAssigned = await tx.query.summoners.findMany({
        columns: { id: true },
        where: eq(summoners.playerId, playerId),
    })
    const currentPuuids = currentlyAssigned.map(summoner => summoner.id)

    if (currentPuuids.length > 0) {
        await tx
            .update(summoners)
            .set({ playerId: null, updatedAt: new Date() })
            .where(inArray(summoners.id, currentPuuids))
    }

    if (puuids.length > 0) {
        await tx
            .update(summoners)
            .set({ playerId, updatedAt: new Date() })
            .where(inArray(summoners.id, puuids))
    }
}

async function syncPlayerRelations(
    tx: Transaction,
    playerId: number,
    data: Pick<ManualPlayerInput, 'nationalities' | 'socialLinks'>
) {
    await tx
        .delete(playerNationalities)
        .where(eq(playerNationalities.playerId, playerId))
    await tx
        .delete(playerSocialLinks)
        .where(eq(playerSocialLinks.playerId, playerId))

    const nationalityValues = [
        ...new Set(
            (data.nationalities ?? [])
                .map(value => value.trim().toUpperCase())
                .filter(value => /^[A-Z]{2}$/.test(value))
        ),
    ]

    if (nationalityValues.length > 0) {
        await tx.insert(playerNationalities).values(
            nationalityValues.map(countryCode => ({
                countryCode,
                playerId,
            }))
        )
    }

    const socialValues = (data.socialLinks ?? [])
        .map(entry => ({
            link: entry.link.trim(),
            platform: entry.platform.trim().toUpperCase(),
            playerId,
        }))
        .filter(entry => entry.platform && entry.link)

    if (socialValues.length > 0) {
        await tx.insert(playerSocialLinks).values(socialValues)
    }
}
