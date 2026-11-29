import {
    db,
    playerNationalities,
    players,
    playerSocialLinks,
    summoners,
} from '@prosbase/db'
import { slugify } from '@prosbase/shared/slug'
import { and, eq, inArray, like, sql } from 'drizzle-orm'

import type { ManualPlayerInput } from './admin-schemas.ts'

import { NotFoundError } from '../../lib/errors.ts'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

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
