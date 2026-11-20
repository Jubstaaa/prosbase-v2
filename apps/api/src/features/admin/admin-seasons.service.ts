import { db } from '@prosbase/db'
import { seasons, splits, splitRegionWindows } from '@prosbase/db/schema'
import { eq, ne } from 'drizzle-orm'
import { NotFoundError } from '../../lib/errors.ts'
import type { RegionWindowInput, RegionWindowUpdateInput, SeasonInput, SplitCreateInput, SplitUpdateInput } from './admin-schemas.ts'

export async function createSeason(input: SeasonInput) {
    const [created] = await db.insert(seasons).values(input).returning()
    return created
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

export async function createSplit(input: SplitCreateInput) {
    const [created] = await db
        .insert(splits)
        .values({
            seasonId: input.seasonId,
            name: input.name?.trim() || null,
            order: input.order,
        })
        .returning()

    return created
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

// Target first: an unknown id leaves the previous current split untouched instead of
// clearing every flag and then finding nothing to set.
export function setCurrentSplit(id: number) {
    return db.transaction(async (tx) => {
        const [target] = await tx.update(splits).set({ isCurrent: true, updatedAt: new Date() }).where(eq(splits.id, id)).returning()
        if (!target) throw new NotFoundError('Split not found')

        await tx.update(splits).set({ isCurrent: false, updatedAt: new Date() }).where(ne(splits.id, id))
        return target
    })
}

export async function upsertRegionWindow(input: RegionWindowInput) {
    const endAt = input.endAt ? new Date(input.endAt) : null

    const [created] = await db
        .insert(splitRegionWindows)
        .values({
            splitId: input.splitId,
            regionCode: input.regionCode.toUpperCase(),
            endAt,
        })
        .onConflictDoUpdate({
            target: [splitRegionWindows.splitId, splitRegionWindows.regionCode],
            set: {
                endAt,
                updatedAt: new Date(),
            },
        })
        .returning()

    return created
}

export async function updateRegionWindow(id: number, input: RegionWindowUpdateInput) {
    const [updated] = await db
        .update(splitRegionWindows)
        .set({
            endAt: input.endAt ? new Date(input.endAt) : null,
            isArchived: input.isArchived ?? false,
            archivedAt: input.isArchived ? new Date() : null,
            updatedAt: new Date(),
        })
        .where(eq(splitRegionWindows.id, id))
        .returning()

    if (!updated) throw new NotFoundError('Window not found')
    return updated
}
