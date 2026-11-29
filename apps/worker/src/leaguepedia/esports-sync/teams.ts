import type { Database } from '@prosbase/db'

import { teams, teamSocialLinks } from '@prosbase/db'
import { slugify } from '@prosbase/shared/slug'
import { chunk } from 'es-toolkit'
import { z } from 'zod'

import { fromExcluded, insertChunked } from '../../runtime/insert-chunked.ts'
import { createLogger } from '../../runtime/logger.ts'
import { cargoText, cargoValue } from '../cargo.ts'
import { getRegionCode } from './codes.ts'
import { assignStableSlugs } from './stable-slugs.ts'
import { defaultSyncDeps, type EsportsSyncDeps } from './sync-deps.ts'
import {
    buildSocialLink,
    decodeHtmlEntities,
    normalizeWikiKey,
    wikiImageUrl,
} from './wiki-text.ts'

const log = createLogger('esports-sync-teams')

const IMAGE_LOOKUP_BATCH = 50

const PROGRESS_EVERY_BATCHES = 10

type SyncDb = EsportsSyncDeps['db']
type TeamRow = z.infer<typeof teamRow>

const teamRow = z.object({
    _pageID: cargoValue,
    _pageName: cargoValue,
    Bluesky: cargoValue,
    Discord: cargoValue,
    Facebook: cargoValue,
    Image: cargoValue,
    Instagram: cargoValue,
    IsDisbanded: cargoValue,
    KICK: cargoValue,
    Name: cargoValue,
    OrganizationPage: cargoText,
    OverviewPage: cargoValue,
    Region: cargoText,
    RenamedTo: cargoText,
    Short: cargoValue,
    Subreddit: cargoValue,
    Twitter: cargoValue,
    Website: cargoValue,
    Youtube: cargoValue,
})

const imageInfoResponse = z.object({
    query: z
        .object({
            pages: z.record(
                z.string(),
                z.object({
                    imageinfo: z
                        .array(z.object({ url: z.string() }))
                        .optional(),
                    title: z.string(),
                })
            ),
        })
        .optional(),
})

function assignTeamSlugs(rows: TeamRow[], existing: Map<number, string>) {
    return assignStableSlugs(
        rows.map(row => ({
            base: slugify(
                normalizeWikiKey(row.OverviewPage) ||
                    normalizeWikiKey(row.Name) ||
                    (row._pageID ?? '')
            ),
            id: Number(row._pageID),
        })),
        existing
    )
}

async function loadTeamSlugs(db: Database): Promise<Map<number, string>> {
    const rows = await db.select({ id: teams.id, slug: teams.slug }).from(teams)
    return new Map(rows.map(row => [row.id, row.slug]))
}

async function resolveImageUrls(
    filenames: string[],
    wikiFetch: EsportsSyncDeps['wikiFetch']
): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    let resolved = 0
    for (const [index, batch] of chunk(
        filenames,
        IMAGE_LOOKUP_BATCH
    ).entries()) {
        if (index > 0 && index % PROGRESS_EVERY_BATCHES === 0) {
            log.info(
                `Looked up ${index * IMAGE_LOOKUP_BATCH} of ${filenames.length} logo files, ${resolved} resolved so far`
            )
        }
        const params = new URLSearchParams({
            action: 'query',
            format: 'json',
            iiprop: 'url',
            prop: 'imageinfo',
            titles: batch.map(f => `File:${f}`).join('|'),
        })
        try {
            const res = await wikiFetch(`/api.php?${params}`)
            const data = imageInfoResponse.safeParse(await res.json())
            if (!data.success) {
                log.warn(
                    { files: batch.length, issue: z.prettifyError(data.error) },
                    `Image lookup answered an unexpected shape, using hashed URLs for ${batch.length} files`
                )
                continue
            }
            for (const page of Object.values(data.data.query?.pages ?? {})) {
                const url = page.imageinfo?.[0]?.url
                if (url) {
                    resolved++
                    const title = page.title
                        .replace(/^File:/i, '')
                        .replaceAll('_', ' ')
                    result.set(title, url)
                    result.set(page.title.replace(/^File:/i, ''), url)
                }
            }
        } catch (error) {
            log.warn(
                { err: error, files: batch.length },
                `Image lookup failed, using hashed URLs for ${batch.length} files`
            )
        }
    }
    log.info(`Resolved ${resolved} of ${filenames.length} logo URLs`)
    return result
}

const TEAM_SOCIAL_FIELDS: {
    field: keyof TeamRow
    platform: string
    prefix?: string
}[] = [
    { field: 'Twitter', platform: 'TWITTER', prefix: 'https://x.com/' },
    { field: 'Youtube', platform: 'YOUTUBE' },
    {
        field: 'Facebook',
        platform: 'FACEBOOK',
        prefix: 'https://facebook.com/',
    },
    {
        field: 'Instagram',
        platform: 'INSTAGRAM',
        prefix: 'https://instagram.com/',
    },
    {
        field: 'Bluesky',
        platform: 'BLUESKY',
        prefix: 'https://bsky.app/profile/',
    },
    { field: 'Discord', platform: 'DISCORD' },
    { field: 'Subreddit', platform: 'REDDIT', prefix: 'https://reddit.com/r/' },
    { field: 'Website', platform: 'WEBSITE' },
    { field: 'KICK', platform: 'KICK', prefix: 'https://kick.com/' },
]

export async function runTeamSync(deps: Partial<EsportsSyncDeps> = {}) {
    const { cargoExportAll, db, wikiFetch } = { ...defaultSyncDeps, ...deps }
    log.info('Fetching teams from Leaguepedia')
    const teamRows = await cargoExportAll(
        { fields: Object.keys(teamRow.shape).join(','), tables: 'Teams' },
        teamRow
    )

    const teamImageFilenames = teamRows.flatMap(t =>
        t.Image ? [decodeHtmlEntities(t.Image)] : []
    )
    log.info(
        `${teamRows.length} teams fetched, resolving ${teamImageFilenames.length} logo URLs`
    )
    const teamImageUrls = await resolveImageUrls(teamImageFilenames, wikiFetch)
    const teamSlugMap = assignTeamSlugs(teamRows, await loadTeamSlugs(db))

    const { socialLinks, teamValues } = buildTeamRecords(
        teamRows,
        teamImageUrls,
        teamSlugMap
    )
    const savedTeams = await saveTeams(db, [...teamValues.values()])
    const synced = savedTeams.length
    await saveSocialLinks(
        db,
        [...socialLinks.values()],
        new Set(savedTeams.map(team => team.id))
    )

    log.info({ synced }, `${synced} teams synced`)
}

function buildTeamRecords(
    teamRows: TeamRow[],
    teamImageUrls: Map<string, string>,
    teamSlugMap: Map<number, string>
) {
    const teamValues = new Map<number, typeof teams.$inferInsert>()
    const socialLinks = new Map<string, typeof teamSocialLinks.$inferInsert>()
    for (const t of teamRows) {
        const wikiId = Number(t._pageID)
        if (!wikiId) continue

        const imageFile = t.Image ? decodeHtmlEntities(t.Image) : null
        teamValues.set(wikiId, {
            hasOrganization: !!(
                t.OrganizationPage && t.OrganizationPage.trim() !== ''
            ),
            id: wikiId,
            isDisbanded: !!t.IsDisbanded,
            isRenamed: !!(t.RenamedTo && t.RenamedTo.trim() !== ''),
            logo: imageFile
                ? teamImageUrls.get(imageFile) || wikiImageUrl(imageFile)
                : null,
            name: decodeHtmlEntities(t.Name),
            regionCode: getRegionCode(t.Region),
            shortName: t.Short ? decodeHtmlEntities(t.Short) : null,
            slug:
                teamSlugMap.get(wikiId) ||
                slugify(decodeHtmlEntities(t.OverviewPage || t.Name || wikiId)),
        })

        for (const sf of TEAM_SOCIAL_FIELDS) {
            const link = buildSocialLink(t[sf.field], sf.prefix)
            if (link)
                socialLinks.set(`${wikiId}:${sf.platform}`, {
                    link,
                    platform: sf.platform,
                    teamId: wikiId,
                })
        }
        const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(decodeHtmlEntities(t.OverviewPage || t.Name))}`
        socialLinks.set(`${wikiId}:LEAGUEPEDIA`, {
            link: leaguepediaLink,
            platform: 'LEAGUEPEDIA',
            teamId: wikiId,
        })
    }
    return { socialLinks, teamValues }
}

async function saveSocialLinks(
    db: SyncDb,
    rows: (typeof teamSocialLinks.$inferInsert)[],
    savedTeamIds: Set<number>
) {
    await insertChunked({
        identify: ({ platform, teamId }) => ({ platform, teamId }),
        insert: batch =>
            db
                .insert(teamSocialLinks)
                .values(batch)
                .onConflictDoUpdate({
                    set: fromExcluded({ link: teamSocialLinks.link }),
                    target: [teamSocialLinks.teamId, teamSocialLinks.platform],
                }),
        log,
        rows: rows.filter(link => savedTeamIds.has(link.teamId)),
        what: 'Team social links',
    })
}

async function saveTeams(db: SyncDb, rows: (typeof teams.$inferInsert)[]) {
    return insertChunked({
        identify: row => ({ teamId: row.id }),
        insert: batch =>
            db
                .insert(teams)
                .values(batch)
                .onConflictDoUpdate({
                    set: {
                        ...fromExcluded({
                            hasOrganization: teams.hasOrganization,
                            isDisbanded: teams.isDisbanded,
                            isRenamed: teams.isRenamed,
                            logo: teams.logo,
                            name: teams.name,
                            regionCode: teams.regionCode,
                            shortName: teams.shortName,
                            slug: teams.slug,
                        }),
                        updatedAt: new Date(),
                    },
                    target: teams.id,
                }),
        log,
        rows,
        what: 'Teams',
    })
}
