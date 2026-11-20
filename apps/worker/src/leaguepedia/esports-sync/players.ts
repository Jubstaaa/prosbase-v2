import { players, playerSocialLinks, playerNationalities } from '@prosbase/db'
import { slugify } from '@prosbase/shared'
import { chunk } from 'es-toolkit'
import { z } from 'zod'
import { cargoText, cargoValue } from '../cargo.ts'
import { getCountryCode } from './codes.ts'
import { fromExcluded, insertChunked } from './insert-chunked.ts'
import { buildPlayerHandleCounts, buildPlayerPhotoMap, PLAYER_IMAGE_FIELDS, playerImageRow, resolvePlayerPhoto } from './player-photos.ts'
import { assignPlayerSlugs, loadPlayerSlugs } from './player-slugs.ts'
import { defaultSyncDeps, type EsportsSyncDeps } from './sync-deps.ts'
import { loadTeamIdLookup, logUnresolvedTeams } from './team-lookup.ts'
import { buildSocialLink, decodeHtmlEntities, normalizeWikiKey } from './wiki-text.ts'
import { flagWomenLeaguePlayers } from './women-league.ts'
import { createLogger } from '../../runtime/logger.ts'

const log = createLogger('esports-sync-players')

// Name fields stay raw: restoreNumericNames needs to see which of them arrived as numbers.
const playerRow = z.object({
    _pageID: cargoValue,
    ID: cargoValue,
    _pageName: cargoValue,
    OverviewPage: cargoValue,
    Player: cargoValue,
    Name: cargoValue,
    Team: cargoValue,
    Role: cargoText,
    Image: cargoValue,
    IsRetired: cargoValue,
    Nationality: z.union([cargoValue, z.array(cargoValue)]),
    Country: cargoValue,
    Birthdate: cargoText,
    Deathdate: cargoText,
    Twitter: cargoValue,
    Facebook: cargoValue,
    Instagram: cargoValue,
    Stream: cargoValue,
    Youtube: cargoValue,
    Weibo: cargoValue,
    Discord: cargoValue,
    Reddit: cargoValue,
    Website: cargoValue,
    Bluesky: cargoValue,
    KICK: cargoValue,
    Threads: cargoValue,
    LinkedIn: cargoValue,
})
type PlayerRow = z.infer<typeof playerRow>

const NAME_FIELDS = ['ID', 'Player', '_pageName', 'OverviewPage'] as const

const cargoQueryNames = z.object({
    cargoquery: z
        .array(
            z.object({
                title: z.object({ id: cargoValue, ID: cargoText, Player: cargoText, page: cargoText, overview: cargoText }),
            }),
        )
        .default([]),
})

// CargoExport turns numeric-looking values into JSON numbers, so the page "0909" arrives
// as 909. The cargoquery API returns strings; re-read the names of just those rows there.
async function restoreNumericNames(rows: PlayerRow[], wikiFetch: EsportsSyncDeps['wikiFetch']): Promise<void> {
    const affected = rows.filter((row) => NAME_FIELDS.some((field) => typeof row[field] === 'number'))
    for (const batch of chunk(affected, 50)) {
        const params = new URLSearchParams({
            action: 'cargoquery',
            format: 'json',
            tables: 'Players',
            fields: 'Players._pageID=id,Players.ID=ID,Players.Player=Player,Players._pageName=page,Players.OverviewPage=overview',
            where: `Players._pageID IN (${batch.map((row) => Number(row._pageID)).join(',')})`,
            limit: '500',
        })
        const res = await wikiFetch(`/api.php?${params}`)
        if (!res.ok) {
            log.warn({ status: res.status, rows: batch.length }, `Numeric name lookup failed, keeping ${batch.length} names as numbers`)
            continue
        }
        const data = cargoQueryNames.safeParse(await res.json())
        if (!data.success) {
            log.warn({ issue: z.prettifyError(data.error), rows: batch.length }, `Numeric name lookup answered an unexpected shape`)
            continue
        }
        const byId = new Map(data.data.cargoquery.map(({ title }) => [Number(title.id), title]))
        for (const row of batch) {
            const title = byId.get(Number(row._pageID))
            if (!title) continue
            row.ID = title.ID || row.ID
            row.Player = title.Player || row.Player
            row._pageName = title.page || row._pageName
            row.OverviewPage = title.overview || row.OverviewPage
        }
    }
}

function detectStreamPlatform(url: string): string {
    if (url.includes('twitch.tv')) return 'TWITCH'
    if (url.includes('kick.com')) return 'KICK'
    if (url.includes('sooplive') || url.includes('afreecatv')) return 'SOOP'
    if (url.includes('youtube.com/live') || url.includes('youtube.com/@')) return 'YOUTUBE_LIVE'
    if (url.includes('douyu')) return 'DOUYU'
    if (url.includes('huya')) return 'HUYA'
    if (url.includes('bilibili')) return 'BILIBILI'
    return 'STREAM'
}

const SOCIAL_FIELDS: { field: Exclude<keyof PlayerRow, 'Nationality'>; platform: string | null; prefix?: string }[] = [
    { field: 'Twitter', platform: 'TWITTER', prefix: 'https://x.com/' },
    { field: 'Facebook', platform: 'FACEBOOK', prefix: 'https://facebook.com/' },
    { field: 'Instagram', platform: 'INSTAGRAM', prefix: 'https://instagram.com/' },
    { field: 'Stream', platform: null },
    { field: 'Youtube', platform: 'YOUTUBE' },
    { field: 'Weibo', platform: 'WEIBO' },
    { field: 'Discord', platform: 'DISCORD' },
    { field: 'Reddit', platform: 'REDDIT', prefix: 'https://reddit.com/user/' },
    { field: 'Website', platform: 'WEBSITE' },
    { field: 'Bluesky', platform: 'BLUESKY', prefix: 'https://bsky.app/profile/' },
    { field: 'KICK', platform: 'KICK', prefix: 'https://kick.com/' },
    { field: 'Threads', platform: 'THREADS', prefix: 'https://threads.net/@' },
    { field: 'LinkedIn', platform: 'LINKEDIN' },
]

export async function runPlayerSync(deps: Partial<EsportsSyncDeps> = {}) {
    const { db, cargoExportAll, wikiFetch } = { ...defaultSyncDeps, ...deps }
    log.debug('Start')
    const teamIdLookup = await loadTeamIdLookup({ db, cargoExportAll })

    const playerImageRows = await cargoExportAll(
        {
            tables: 'PlayerImages,Tournaments',
            fields: PLAYER_IMAGE_FIELDS,
            where: 'PlayerImages.IsProfileImage=1',
            joinOn: 'PlayerImages.Tournament=Tournaments.OverviewPage',
        },
        playerImageRow,
    )
    log.debug(`Processing ${playerImageRows.length} player image rows`)
    const playerPhotoMap = buildPlayerPhotoMap(playerImageRows)
    log.debug(`${playerPhotoMap.size} player photo URLs generated`)

    const playerRows = await cargoExportAll({ tables: 'Players', fields: Object.keys(playerRow.shape).join(',') }, playerRow)
    log.debug(`Processing ${playerRows.length} players`)
    await restoreNumericNames(playerRows, wikiFetch)
    const playerSlugMap = assignPlayerSlugs(playerRows, await loadPlayerSlugs(db))
    const playerHandleCounts = buildPlayerHandleCounts(playerRows)

    const unresolvedTeams = new Map<string, number>()
    // Keyed like their conflict targets: one statement cannot upsert a row twice, and a
    // Stream link can resolve to a platform that also has its own field (KICK).
    const playerValues = new Map<number, typeof players.$inferInsert>()
    const nationalities = new Map<string, typeof playerNationalities.$inferInsert>()
    const socialLinks = new Map<string, typeof playerSocialLinks.$inferInsert>()
    for (const p of playerRows) {
        try {
            const wikiId = Number(p._pageID)
            if (!wikiId) continue

            const teamKey = normalizeWikiKey(p.Team)
            const teamId = teamKey ? (teamIdLookup.get(teamKey) ?? null) : null
            if (teamKey && !teamId) unresolvedTeams.set(teamKey, (unresolvedTeams.get(teamKey) ?? 0) + 1)
            const legacyDisplayName = normalizeWikiKey(p.ID)
            const wikiPageName = normalizeWikiKey(p._pageName)
            const overviewName = normalizeWikiKey(p.OverviewPage)
            const playerFieldName = normalizeWikiKey(p.Player)

            playerValues.set(wikiId, {
                id: wikiId,
                source: 'fandom',
                rosterName: legacyDisplayName || playerFieldName || overviewName,
                realName: p.Name ? decodeHtmlEntities(p.Name) : null,
                slug: playerSlugMap.get(wikiId) || slugify(legacyDisplayName || playerFieldName || overviewName || wikiPageName || wikiId),
                role: p.Role?.toUpperCase() || null,
                photo: resolvePlayerPhoto(p, playerPhotoMap, playerHandleCounts),
                teamId,
                isRetired: !!p.IsRetired,
                birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                deathdate: p.Deathdate && p.Deathdate !== '' ? p.Deathdate : null,
            })

            const nationalityValues = Array.isArray(p.Nationality) ? p.Nationality : p.Nationality ? [p.Nationality] : []
            const countryCandidates = [...nationalityValues, p.Country].map((value) => String(value ?? '').trim()).filter(Boolean)
            for (const country of countryCandidates) {
                const countryCode = getCountryCode(country)
                if (countryCode) nationalities.set(`${wikiId}:${countryCode}`, { playerId: wikiId, countryCode })
            }

            for (const sf of SOCIAL_FIELDS) {
                const link = buildSocialLink(p[sf.field], sf.prefix)
                if (!link) continue
                const platform = sf.platform || detectStreamPlatform(link)
                socialLinks.set(`${wikiId}:${platform}`, { playerId: wikiId, platform, link })
            }

            if (wikiPageName) {
                const link = `https://lol.fandom.com/wiki/${encodeURIComponent(wikiPageName)}`
                socialLinks.set(`${wikiId}:LEAGUEPEDIA`, { playerId: wikiId, platform: 'LEAGUEPEDIA', link })
            }
        } catch (err) {
            log.error({ err, player: p.Player }, `Player "${p.Player}" failed`)
        }
    }

    const savedPlayerIds = new Set<number>()
    const synced = await insertChunked(log, 'Players', [...playerValues.values()], async (batch) => {
        await db
            .insert(players)
            .values(batch)
            .onConflictDoUpdate({
                target: players.id,
                set: {
                    ...fromExcluded({
                        source: players.source,
                        rosterName: players.rosterName,
                        realName: players.realName,
                        slug: players.slug,
                        role: players.role,
                        photo: players.photo,
                        teamId: players.teamId,
                        isRetired: players.isRetired,
                        birthdate: players.birthdate,
                        deathdate: players.deathdate,
                    }),
                    updatedAt: new Date(),
                },
            })
        for (const player of batch) savedPlayerIds.add(player.id)
    })

    // A player that failed to save keeps none of its rows, so nothing points at a missing player.
    const isSaved = (row: { playerId: number }) => savedPlayerIds.has(row.playerId)
    await insertChunked(log, 'Player nationalities', [...nationalities.values()].filter(isSaved), (batch) =>
        db.insert(playerNationalities).values(batch).onConflictDoNothing(),
    )
    await insertChunked(log, 'Player social links', [...socialLinks.values()].filter(isSaved), (batch) =>
        db
            .insert(playerSocialLinks)
            .values(batch)
            .onConflictDoUpdate({
                target: [playerSocialLinks.playerId, playerSocialLinks.platform],
                set: fromExcluded({ link: playerSocialLinks.link }),
            }),
    )

    logUnresolvedTeams(log, unresolvedTeams)
    log.info({ synced }, `${synced} players synced`)

    await flagWomenLeaguePlayers({ db, cargoExportAll })
}
