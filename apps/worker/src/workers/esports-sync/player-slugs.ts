import { players } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { slugify } from '@prosbase/types'
import type { CargoValue } from '../../cargo.ts'
import { normalizeWikiKey } from './wiki-text.ts'

type SlugSource = Partial<Record<'_pageID' | 'ID' | 'Player' | 'OverviewPage', CargoValue>>

function playerBaseSlug(row: SlugSource): string {
    return slugify(normalizeWikiKey(row.ID) || normalizeWikiKey(row.Player) || normalizeWikiKey(row.OverviewPage) || (row._pageID ?? ''))
}

function isSlugForBase(slug: string, base: string): boolean {
    return slug === base || (slug.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1)))
}

// Slugs are public URLs. A player keeps theirs while their name still produces it; a new
// or renamed player takes the first free one, checked against every slug in the table
// (manual and mixed-case ones included), not only against this run's rows.
export function assignPlayerSlugs(rows: SlugSource[], existing: Map<number, string>): Map<number, string> {
    const taken = new Set([...existing.values()].map((slug) => slug.toLowerCase()))
    const slugById = new Map<number, string>()
    const pending: { wikiId: number; base: string }[] = []

    for (const row of [...rows].sort((a, b) => Number(a._pageID) - Number(b._pageID))) {
        const wikiId = Number(row._pageID)
        if (!wikiId) continue

        const base = playerBaseSlug(row)
        const current = existing.get(wikiId)

        if (current && isSlugForBase(current, base)) {
            slugById.set(wikiId, current)
            continue
        }

        if (current) taken.delete(current.toLowerCase())
        pending.push({ wikiId, base })
    }

    for (const { wikiId, base } of pending) {
        let slug = base
        for (let suffix = 1; taken.has(slug); suffix++) slug = `${base}-${suffix}`
        taken.add(slug)
        slugById.set(wikiId, slug)
    }

    return slugById
}

export async function loadPlayerSlugs(db: Database): Promise<Map<number, string>> {
    const rows = await db.select({ id: players.id, slug: players.slug }).from(players)
    return new Map(rows.map((row) => [row.id, row.slug]))
}
