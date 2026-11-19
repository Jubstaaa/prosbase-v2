import { db, teams, teamSocialLinks } from '@prosbase/db'
import { slugify } from '@prosbase/types'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { cargoExportAll, cargoText, cargoValue, wikiFetch } from '../../cargo.ts'
import { createLogger } from '../../logger.ts'
import { getRegionCode } from './codes.ts'
import { insertChunked } from './insert-chunked.ts'
import { buildSocialLink, decodeHtmlEntities, normalizeWikiKey, wikiImageUrl } from './wiki-text.ts'

const log = createLogger('esports-sync-teams')

const teamRow = z.object({
    _pageID: cargoValue,
    _pageName: cargoValue,
    OverviewPage: cargoValue,
    Name: cargoValue,
    Short: cargoValue,
    Image: cargoValue,
    Region: cargoText,
    IsDisbanded: cargoValue,
    RenamedTo: cargoText,
    OrganizationPage: cargoText,
    Twitter: cargoValue,
    Youtube: cargoValue,
    Facebook: cargoValue,
    Instagram: cargoValue,
    Bluesky: cargoValue,
    Discord: cargoValue,
    Subreddit: cargoValue,
    Website: cargoValue,
    KICK: cargoValue,
})
type TeamRow = z.infer<typeof teamRow>

const imageInfoResponse = z.object({
    query: z
        .object({
            pages: z.record(z.string(), z.object({ title: z.string(), imageinfo: z.array(z.object({ url: z.string() })).optional() })),
        })
        .optional(),
})

function buildUniqueTeamSlugMap(rows: TeamRow[]) {
    const idsByBaseSlug = new Map<string, number[]>()

    for (const row of rows) {
        const overviewName = normalizeWikiKey(row.OverviewPage)
        const teamName = normalizeWikiKey(row.Name)
        const baseSlug = slugify(overviewName || teamName || (row._pageID ?? ''))
        const ids = idsByBaseSlug.get(baseSlug) ?? []
        ids.push(Number(row._pageID))
        idsByBaseSlug.set(baseSlug, ids)
    }

    const slugById = new Map<number, string>()

    for (const [baseSlug, ids] of idsByBaseSlug.entries()) {
        ids.toSorted((a, b) => a - b).forEach((wikiId, duplicateIndex) => {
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
            const data = imageInfoResponse.safeParse(await res.json())
            if (!data.success) {
                log.warn(
                    { issue: z.prettifyError(data.error), files: batch.length },
                    `Image lookup answered an unexpected shape, using hashed URLs for ${batch.length} files`,
                )
                continue
            }
            for (const page of Object.values(data.data.query?.pages ?? {})) {
                const url = page.imageinfo?.[0]?.url
                if (url) {
                    const title = page.title.replace(/^File:/i, '').replace(/_/g, ' ')
                    result.set(title, url)
                    result.set(page.title.replace(/^File:/i, ''), url)
                }
            }
        } catch (error) {
            log.warn({ err: error, files: batch.length }, `Image lookup failed, using hashed URLs for ${batch.length} files`)
        }
    }
    return result
}

const TEAM_SOCIAL_FIELDS: { field: keyof TeamRow; platform: string; prefix?: string }[] = [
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
    log.debug('Start')
    const teamRows = await cargoExportAll({ tables: 'Teams', fields: Object.keys(teamRow.shape).join(',') }, teamRow)

    const teamImageFilenames = teamRows.flatMap((t) => (t.Image ? [decodeHtmlEntities(t.Image)] : []))
    log.debug(`Resolving ${teamImageFilenames.length} team image URLs`)
    const teamImageUrls = await resolveImageUrls(teamImageFilenames)
    log.debug(`Resolved ${teamImageUrls.size} team image URLs`)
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
            await insertChunked(log, 'Team social links', socialLinks, (batch) =>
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
        } catch (err) {
            log.error({ err, team: t.Name }, `Team "${t.Name}" failed`)
        }
    }

    log.info({ synced }, `${synced} teams synced`)
}
