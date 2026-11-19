import { db, teams, teamSocialLinks } from '@prosbase/db'
import { slugify } from '@prosbase/types'
import { sql } from 'drizzle-orm'
import { cargoExportAll, wikiFetch } from '../../cargo.ts'
import { getRegionCode } from './codes.ts'
import { insertChunked } from './insert-chunked.ts'
import { buildSocialLink, decodeHtmlEntities, normalizeWikiKey, wikiImageUrl } from './wiki-text.ts'

function buildUniqueTeamSlugMap(rows: any[]) {
    const rowsByBaseSlug = new Map<string, number[]>()

    rows.forEach((row, index) => {
        const overviewName = normalizeWikiKey(row.OverviewPage)
        const teamName = normalizeWikiKey(row.Name)
        const baseSlug = slugify(overviewName || teamName || row._pageID)
        const indexes = rowsByBaseSlug.get(baseSlug) ?? []
        indexes.push(index)
        rowsByBaseSlug.set(baseSlug, indexes)
    })

    const slugById = new Map<number, string>()

    for (const [baseSlug, indexes] of rowsByBaseSlug.entries()) {
        const sortedIndexes = [...indexes].sort((a, b) => Number(rows[a]._pageID) - Number(rows[b]._pageID))
        sortedIndexes.forEach((rowIndex, duplicateIndex) => {
            const wikiId = Number(rows[rowIndex]._pageID)
            if (!wikiId) return
            slugById.set(wikiId, duplicateIndex === 0 ? baseSlug : `${baseSlug}-${duplicateIndex}`)
        })
    }

    return slugById
}

async function resolveImageUrls(filenames: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    const batchSize = 50
    for (let i = 0; i < filenames.length; i += batchSize) {
        const batch = filenames.slice(i, i + batchSize)
        const params = new URLSearchParams({
            action: 'query',
            titles: batch.map((f) => `File:${f}`).join('|'),
            prop: 'imageinfo',
            iiprop: 'url',
            format: 'json',
        })
        try {
            const res = await wikiFetch(`/api.php?${params}`)
            const data = (await res.json()) as any
            for (const page of Object.values(data.query?.pages ?? {}) as any[]) {
                const url = page.imageinfo?.[0]?.url
                if (url) {
                    const title = page.title.replace(/^File:/i, '').replace(/_/g, ' ')
                    result.set(title, url)
                    result.set(page.title.replace(/^File:/i, ''), url)
                }
            }
        } catch (error) {
            console.warn(`[Sync:Teams] Image lookup failed, using hashed URLs for ${batch.length} files:`, (error as Error).message)
        }
    }
    return result
}

const TEAM_SOCIAL_FIELDS: { field: string; platform: string; prefix?: string }[] = [
    { field: 'Twitter', platform: 'TWITTER', prefix: 'https://x.com/' },
    { field: 'Youtube', platform: 'YOUTUBE' },
    { field: 'Facebook', platform: 'FACEBOOK', prefix: 'https://facebook.com/' },
    { field: 'Instagram', platform: 'INSTAGRAM', prefix: 'https://instagram.com/' },
    { field: 'Bluesky', platform: 'BLUESKY', prefix: 'https://bsky.app/profile/' },
    { field: 'Discord', platform: 'DISCORD' },
    { field: 'Subreddit', platform: 'REDDIT', prefix: 'https://reddit.com/r/' },
    { field: 'Website', platform: 'WEBSITE' },
    { field: 'KICK', platform: 'KICK', prefix: 'https://kick.com/' },
]

export async function runTeamSync() {
    console.log('[Sync:Teams] START')
    const teamRows = await cargoExportAll({
        tables: 'Teams',
        fields: '_pageID,_pageName,OverviewPage,Name,Short,Image,Region,IsDisbanded,RenamedTo,OrganizationPage,Twitter,Youtube,Facebook,Instagram,Bluesky,Discord,Subreddit,Website,KICK',
    })

    const teamImageFilenames = teamRows.map((t: any) => (t.Image ? decodeHtmlEntities(t.Image) : null)).filter(Boolean) as string[]
    console.log(`[Sync:Teams] Resolving ${teamImageFilenames.length} team image URLs...`)
    const teamImageUrls = await resolveImageUrls(teamImageFilenames)
    console.log(`[Sync:Teams] Resolved ${teamImageUrls.size} team image URLs`)
    const teamSlugMap = buildUniqueTeamSlugMap(teamRows)

    let synced = 0
    for (const t of teamRows) {
        try {
            const wikiId = Number(t._pageID)
            if (!wikiId) continue

            const imageFile = t.Image ? decodeHtmlEntities(t.Image) : null
            const logo = imageFile ? teamImageUrls.get(imageFile) || wikiImageUrl(imageFile) : null
            const teamSlug = teamSlugMap.get(wikiId) || slugify(decodeHtmlEntities(t.OverviewPage || t.Name || wikiId))
            const disbanded = !!t.IsDisbanded
            const renamed = !!(t.RenamedTo && t.RenamedTo.trim() !== '')
            const hasOrganization = !!(t.OrganizationPage && t.OrganizationPage.trim() !== '')
            const teamName = decodeHtmlEntities(t.Name)
            const teamShortName = t.Short ? decodeHtmlEntities(t.Short) : null

            await db
                .insert(teams)
                .values({
                    id: wikiId,
                    name: teamName,
                    shortName: teamShortName,
                    slug: teamSlug,
                    logo,
                    regionCode: getRegionCode(t.Region),
                    isDisbanded: disbanded,
                    isRenamed: renamed,
                    hasOrganization,
                })
                .onConflictDoUpdate({
                    target: teams.id,
                    set: {
                        name: teamName,
                        shortName: teamShortName,
                        slug: teamSlug,
                        logo,
                        regionCode: getRegionCode(t.Region),
                        isDisbanded: disbanded,
                        isRenamed: renamed,
                        hasOrganization,
                        updatedAt: new Date(),
                    },
                })

            const socialLinks = TEAM_SOCIAL_FIELDS.flatMap((sf) => {
                const link = buildSocialLink(t[sf.field], sf.prefix)
                return link ? [{ teamId: wikiId, platform: sf.platform, link }] : []
            })
            await insertChunked('Sync:Teams social links', socialLinks, (batch) =>
                db
                    .insert(teamSocialLinks)
                    .values(batch)
                    .onConflictDoUpdate({
                        target: [teamSocialLinks.teamId, teamSocialLinks.platform],
                        set: { link: sql`excluded.link` },
                    }),
            )

            const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(decodeHtmlEntities(t.OverviewPage || t.Name))}`
            await db
                .insert(teamSocialLinks)
                .values({ teamId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
                .onConflictDoUpdate({ target: [teamSocialLinks.teamId, teamSocialLinks.platform], set: { link: leaguepediaLink } })

            synced++
        } catch (err: any) {
            console.error(`[Sync:Teams] Team error "${t.Name}"`)
            console.error(err?.stack || err?.message || err)
            if (err?.cause) console.error('[Sync:Teams] Team error cause:', err.cause)
        }
    }

    console.log(`[Sync:Teams] ${synced} teams synced`)
}
