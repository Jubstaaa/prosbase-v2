import { db, seasons, splitRegionWindows, splits } from '@prosbase/db'
import { eq, ne } from 'drizzle-orm'

import type {
    RegionWindowInput,
    RegionWindowUpdateInput,
    SeasonInput,
    SplitCreateInput,
    SplitUpdateInput,
} from './admin-schemas.ts'

import { NotFoundError } from '../../lib/errors.ts'

export async function createSeason(input: SeasonInput) {
    const [created] = await db.insert(seasons).values(input).returning()
    return created
}

export async function createSplit(input: SplitCreateInput) {
    const [created] = await db
        .insert(splits)
        .values({
            name: input.name?.trim() || null,
            order: input.order,
            seasonId: input.seasonId,
        })
        .returning()

    return created
}

export function setCurrentSplit(id: number) {
    return db.transaction(async tx => {
        const [target] = await tx
            .update(splits)
            .set({ isCurrent: true, updatedAt: new Date() })
            .where(eq(splits.id, id))
            .returning()
        if (!target) throw new NotFoundError('Split not found')

        await tx
            .update(splits)
            .set({ isCurrent: false, updatedAt: new Date() })
            .where(ne(splits.id, id))
        return target
    })
}

export async function updateRegionWindow(
    id: number,
    input: RegionWindowUpdateInput
) {
    const [updated] = await db
        .update(splitRegionWindows)
        .set({
            archivedAt: input.isArchived ? new Date() : null,
            endAt: input.endAt ? new Date(input.endAt) : null,
            isArchived: input.isArchived ?? false,
            updatedAt: new Date(),
        })
        .where(eq(splitRegionWindows.id, id))
        .returning()

    if (!updated) throw new NotFoundError('Window not found')
    return updated
}

export async function updateSeason(id: number, input: SeasonInput) {
    const [updated] = await db
        .update(seasons)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(seasons.id, id))
        .returning()

    if (!updated) throw new NotFoundError('Season not found')
    return updated
}

export async function updateSplit(id: number, input: SplitUpdateInput) {
    const [updated] = await db
        .update(splits)
        .set({
            name: input.name?.trim() || null,
            order: input.order,
            updatedAt: new Date(),
        })
        .where(eq(splits.id, id))
        .returning()

    if (!updated) throw new NotFoundError('Split not found')
    return updated
}

export async function upsertRegionWindow(input: RegionWindowInput) {
    const endAt = input.endAt ? new Date(input.endAt) : null

    const [created] = await db
        .insert(splitRegionWindows)
        .values({
            endAt,
            regionCode: input.regionCode.toUpperCase(),
            splitId: input.splitId,
        })
        .onConflictDoUpdate({
            set: {
                endAt,
                updatedAt: new Date(),
            },
            target: [splitRegionWindows.splitId, splitRegionWindows.regionCode],
        })
        .returning()

    return created
}
