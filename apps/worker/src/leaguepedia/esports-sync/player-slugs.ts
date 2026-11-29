import type { Database } from '@prosbase/db'

import { players } from '@prosbase/db'
import { slugify } from '@prosbase/shared/slug'

import type { CargoValue } from '../cargo.ts'

import { assignStableSlugs } from './stable-slugs.ts'
import { normalizeWikiKey } from './wiki-text.ts'

type SlugSource = Partial<
    Record<'_pageID' | 'ID' | 'OverviewPage' | 'Player', CargoValue>
>

export function assignPlayerSlugs(
    rows: SlugSource[],
    existing: Map<number, string>
): Map<number, string> {
    return assignStableSlugs(
        rows.map(row => ({
            base: playerBaseSlug(row),
            id: Number(row._pageID),
        })),
        existing
    )
}

export async function loadPlayerSlugs(
    db: Database
): Promise<Map<number, string>> {
    const rows = await db
        .select({ id: players.id, slug: players.slug })
        .from(players)
    return new Map(rows.map(row => [row.id, row.slug]))
}

function playerBaseSlug(row: SlugSource): string {
    return slugify(
        normalizeWikiKey(row.ID) ||
            normalizeWikiKey(row.Player) ||
            normalizeWikiKey(row.OverviewPage) ||
            (row._pageID ?? '')
    )
}
