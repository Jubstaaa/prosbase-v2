import { teams, teamSocialLinks } from '@prosbase/db'
import { slugify } from '@prosbase/shared'
import { chunk } from 'es-toolkit'
import { z } from 'zod'
import { cargoText, cargoValue } from '../cargo.ts'
import { createLogger } from '../../runtime/logger.ts'
import { getRegionCode } from './codes.ts'
import { fromExcluded, insertChunked } from '../../runtime/insert-chunked.ts'
import { defaultSyncDeps, type EsportsSyncDeps } from './sync-deps.ts'
import { buildSocialLink, decodeHtmlEntities, normalizeWikiKey, wikiImageUrl } from './wiki-text.ts'

const log = createLogger('esports-sync-teams')

const IMAGE_LOOKUP_BATCH = 50
// About a minute apart at the wiki's request spacing, so a long first run shows it is moving.
const PROGRESS_EVERY_BATCHES = 10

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

async function resolveImageUrls(filenames: string[], wikiFetch: EsportsSyncDeps['wikiFetch']): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    let resolved = 0
    for (const [index, batch] of chunk(filenames, IMAGE_LOOKUP_BATCH).entries()) {
        if (index > 0 && index % PROGRESS_EVERY_BATCHES === 0) {
            log.info(`Looked up ${index * IMAGE_LOOKUP_BATCH} of ${filenames.length} logo files, ${resolved} resolved so far`)
        }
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
                    resolved++
                    const title = page.title.replace(/^File:/i, '').replace(/_/g, ' ')
                    result.set(title, url)
                    result.set(page.title.replace(/^File:/i, ''), url)
                }
            }
        } catch (error) {
            log.warn({ err: error, files: batch.length }, `Image lookup failed, using hashed URLs for ${batch.length} files`)
        }
    }
    log.info(`Resolved ${resolved} of ${filenames.length} logo URLs`)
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

export async function runTeamSync(deps: Partial<EsportsSyncDeps> = {}) {
    const { db, cargoExportAll, wikiFetch } = { ...defaultSyncDeps, ...deps }
    log.info('Fetching teams from Leaguepedia')
    const teamRows = await cargoExportAll({ tables: 'Teams', fields: Object.keys(teamRow.shape).join(',') }, teamRow)

    const teamImageFilenames = teamRows.flatMap((t) => (t.Image ? [decodeHtmlEntities(t.Image)] : []))
    log.info(`${teamRows.length} teams fetched, resolving ${teamImageFilenames.length} logo URLs`)
    const teamImageUrls = await resolveImageUrls(teamImageFilenames, wikiFetch)
    const teamSlugMap = buildUniqueTeamSlugMap(teamRows)

    // Keyed like their conflict targets: one statement cannot upsert a row twice, and the
    // last Cargo row for a key is the one that wins.
    const teamValues = new Map<number, typeof teams.$inferInsert>()
    const socialLinks = new Map<string, typeof teamSocialLinks.$inferInsert>()
    for (const t of teamRows) {
        const wikiId = Number(t._pageID)
        if (!wikiId) continue

        const imageFile = t.Image ? decodeHtmlEntities(t.Image) : null
        teamValues.set(wikiId, {
            id: wikiId,
            name: decodeHtmlEntities(t.Name),
            shortName: t.Short ? decodeHtmlEntities(t.Short) : null,
            slug: teamSlugMap.get(wikiId) || slugify(decodeHtmlEntities(t.OverviewPage || t.Name || wikiId)),
            logo: imageFile ? teamImageUrls.get(imageFile) || wikiImageUrl(imageFile) : null,
            regionCode: getRegionCode(t.Region),
            isDisbanded: !!t.IsDisbanded,
            isRenamed: !!(t.RenamedTo && t.RenamedTo.trim() !== ''),
            hasOrganization: !!(t.OrganizationPage && t.OrganizationPage.trim() !== ''),
        })

        for (const sf of TEAM_SOCIAL_FIELDS) {
            const link = buildSocialLink(t[sf.field], sf.prefix)
            if (link) socialLinks.set(`${wikiId}:${sf.platform}`, { teamId: wikiId, platform: sf.platform, link })
        }
        const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(decodeHtmlEntities(t.OverviewPage || t.Name))}`
        socialLinks.set(`${wikiId}:LEAGUEPEDIA`, { teamId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
    }

    const savedTeams = await insertChunked({
        log,
        what: 'Teams',
        rows: [...teamValues.values()],
        insert: (batch) =>
            db
                .insert(teams)
                .values(batch)
                .onConflictDoUpdate({
                    target: teams.id,
                    set: {
                        ...fromExcluded({
                            name: teams.name,
                            shortName: teams.shortName,
                            slug: teams.slug,
                            logo: teams.logo,
                            regionCode: teams.regionCode,
                            isDisbanded: teams.isDisbanded,
                            isRenamed: teams.isRenamed,
                            hasOrganization: teams.hasOrganization,
                        }),
                        updatedAt: new Date(),
                    },
                }),
    })
    const synced = savedTeams.length

    // Links of a team that failed to save are left out, as its row is not there to own them.
    const savedTeamIds = new Set(savedTeams.map((team) => team.id))
    await insertChunked({
        log,
        what: 'Team social links',
        rows: [...socialLinks.values()].filter((link) => savedTeamIds.has(link.teamId)),
        insert: (batch) =>
            db
                .insert(teamSocialLinks)
                .values(batch)
                .onConflictDoUpdate({
                    target: [teamSocialLinks.teamId, teamSocialLinks.platform],
                    set: fromExcluded({ link: teamSocialLinks.link }),
                }),
    })

    log.info({ synced }, `${synced} teams synced`)
}
