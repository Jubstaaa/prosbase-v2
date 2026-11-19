import { slugify } from '@prosbase/types'
import { z } from 'zod'
import { cargoValue, type CargoValue } from '../../cargo.ts'
import { decodeHtmlEntities, normalizeWikiKey, wikiImageUrl } from './wiki-text.ts'

export const PLAYER_IMAGE_FIELDS =
    'PlayerImages.FileName=FileName,PlayerImages.Link=Link,PlayerImages.SortDate=SortDate,Tournaments.DateStart=TournamentDate'

export const playerImageRow = z.object({ FileName: cargoValue, Link: cargoValue, SortDate: cargoValue, TournamentDate: cargoValue })
type PlayerImageRow = z.infer<typeof playerImageRow>

type PlayerNames = Partial<Record<'ID' | 'Player' | 'OverviewPage' | '_pageName' | 'Image', CargoValue>>

// Mirrors Leaguepedia's infobox, which shows the most recent image: the explicit
// SortDate, else the date of the tournament the photo is from, else the filename year.
function photoRecency(row: PlayerImageRow, filename: string): string {
    const date = row.SortDate || row.TournamentDate
    return date ? String(date) : filename.match(/20\d{2}/)?.[0] || ''
}

export function buildPlayerPhotoMap(imageRows: PlayerImageRow[]): Map<string, string> {
    const playerBest = new Map<string, { filename: string; recency: string }>()

    for (const row of imageRows) {
        const link = normalizeWikiKey(row.Link)
        const filename = row.FileName ? decodeHtmlEntities(row.FileName) : null
        if (!link || !filename) continue

        const recency = photoRecency(row, filename)
        const current = playerBest.get(link)

        if (!current || recency > current.recency) {
            playerBest.set(link, { filename, recency })
        }
    }

    const result = new Map<string, string>()
    for (const [link, { filename }] of playerBest) {
        const url = wikiImageUrl(filename)
        result.set(link, url)
        result.set(slugify(link), url)
    }
    return result
}

function playerHandle(row: PlayerNames): string {
    return slugify(normalizeWikiKey(row.ID) || normalizeWikiKey(row.Player))
}

export function buildPlayerHandleCounts(rows: PlayerNames[]): Map<string, number> {
    const counts = new Map<string, number>()
    for (const row of rows) {
        const handle = playerHandle(row)
        if (handle) counts.set(handle, (counts.get(handle) ?? 0) + 1)
    }
    return counts
}

export function resolvePlayerPhoto(row: PlayerNames, photoMap: Map<string, string>, handleCounts: Map<string, number>): string | null {
    const pageKeys = [normalizeWikiKey(row.OverviewPage), normalizeWikiKey(row._pageName)]
    const handleKeys = handleCounts.get(playerHandle(row)) === 1 ? [normalizeWikiKey(row.Player), normalizeWikiKey(row.ID)] : []
    const keys = [...pageKeys, ...handleKeys].filter(Boolean)

    for (const key of [...keys, ...keys.map((key) => slugify(key))]) {
        const photo = photoMap.get(key)
        if (photo) return photo
    }

    return row.Image ? wikiImageUrl(decodeHtmlEntities(row.Image)) : null
}
