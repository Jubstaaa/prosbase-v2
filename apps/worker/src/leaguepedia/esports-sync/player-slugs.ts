import { players } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { slugify } from '@prosbase/shared'
import type { CargoValue } from '../cargo.ts'
import { assignStableSlugs } from './stable-slugs.ts'
import { normalizeWikiKey } from './wiki-text.ts'

type SlugSource = Partial<Record<'_pageID' | 'ID' | 'Player' | 'OverviewPage', CargoValue>>

function playerBaseSlug(row: SlugSource): string {
    return slugify(normalizeWikiKey(row.ID) || normalizeWikiKey(row.Player) || normalizeWikiKey(row.OverviewPage) || (row._pageID ?? ''))
}

export function assignPlayerSlugs(rows: SlugSource[], existing: Map<number, string>): Map<number, string> {
    return assignStableSlugs(
        rows.map((row) => ({ id: Number(row._pageID), base: playerBaseSlug(row) })),
        existing,
    )
}

export async function loadPlayerSlugs(db: Database): Promise<Map<number, string>> {
    const rows = await db.select({ id: players.id, slug: players.slug }).from(players)
    return new Map(rows.map((row) => [row.id, row.slug]))
}
