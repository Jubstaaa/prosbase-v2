import type { Database } from '@prosbase/db'

import { playerNationalities, players, playerSocialLinks } from '@prosbase/db'
import { slugify } from '@prosbase/shared/slug'
import { chunk } from 'es-toolkit'
import { z } from 'zod'

import { fromExcluded, insertChunked } from '../../runtime/insert-chunked.ts'
import { createLogger } from '../../runtime/logger.ts'
import { streamPlatform } from '../../stream-links.ts'
import { cargoText, cargoValue } from '../cargo.ts'
import { getCountryCode } from './codes.ts'
import {
    buildPlayerHandleCounts,
    buildPlayerPhotoMap,
    PLAYER_IMAGE_FIELDS,
    playerImageRow,
    resolvePlayerPhoto,
} from './player-photos.ts'
import { assignPlayerSlugs, loadPlayerSlugs } from './player-slugs.ts'
import { defaultSyncDeps, type EsportsSyncDeps } from './sync-deps.ts'
import { loadTeamIdLookup, logUnresolvedTeams } from './team-lookup.ts'
import {
    buildSocialLink,
    decodeHtmlEntities,
    normalizeWikiKey,
} from './wiki-text.ts'
import { flagWomenLeaguePlayers } from './women-league.ts'

const log = createLogger('esports-sync-players')

export const playerRow = z.object({
    _pageID: cargoValue,
    _pageName: cargoValue,
    Birthdate: cargoText,
    Bluesky: cargoValue,
    Country: cargoValue,
    Deathdate: cargoText,
    Discord: cargoValue,
    Facebook: cargoValue,
    ID: cargoValue,
    Image: cargoValue,
    Instagram: cargoValue,
    IsRetired: cargoValue,
    KICK: cargoValue,
    LinkedIn: cargoValue,
    Name: cargoValue,
    Nationality: z.union([cargoValue, z.array(cargoValue)]),
    OverviewPage: cargoValue,
    Player: cargoValue,
    Reddit: cargoValue,
    Role: cargoText,
    Stream: cargoValue,
    Team: cargoValue,
    Threads: cargoValue,
    Twitter: cargoValue,
    Website: cargoValue,
    Weibo: cargoValue,
    Youtube: cargoValue,
})
type PlayerRow = z.infer<typeof playerRow>

const NAME_FIELDS = ['ID', 'Player', '_pageName', 'OverviewPage'] as const

const cargoQueryNames = z.object({
    cargoquery: z
        .array(
            z.object({
                title: z.object({
                    id: cargoValue,
                    ID: cargoText,
                    overview: cargoText,
                    page: cargoText,
                    Player: cargoText,
                }),
            })
        )
        .default([]),
})

async function restoreNumericNames(
    rows: PlayerRow[],
    wikiFetch: EsportsSyncDeps['wikiFetch']
): Promise<void> {
    const affected = rows.filter(row =>
        NAME_FIELDS.some(field => typeof row[field] === 'number')
    )
    for (const batch of chunk(affected, 50)) {
        const params = new URLSearchParams({
            action: 'cargoquery',
            fields: 'Players._pageID=id,Players.ID=ID,Players.Player=Player,Players._pageName=page,Players.OverviewPage=overview',
            format: 'json',
            limit: '500',
            tables: 'Players',
            where: `Players._pageID IN (${batch.map(row => Number(row._pageID)).join(',')})`,
        })
        const res = await wikiFetch(`/api.php?${params}`)
        if (!res.ok) {
            log.warn(
                { rows: batch.length, status: res.status },
                `Numeric name lookup failed, keeping ${batch.length} names as numbers`
            )
            continue
        }
        const data = cargoQueryNames.safeParse(await res.json())
        if (!data.success) {
            log.warn(
                { issue: z.prettifyError(data.error), rows: batch.length },
                `Numeric name lookup answered an unexpected shape`
            )
            continue
        }
        const byId = new Map(
            data.data.cargoquery.map(({ title }) => [Number(title.id), title])
        )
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

const SOCIAL_FIELDS: {
    field: Exclude<keyof PlayerRow, 'Nationality'>
    platform: null | string
    prefix?: string
}[] = [
    { field: 'Twitter', platform: 'TWITTER', prefix: 'https://x.com/' },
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
    { field: 'Stream', platform: null },
    { field: 'Youtube', platform: 'YOUTUBE' },
    { field: 'Weibo', platform: 'WEIBO' },
    { field: 'Discord', platform: 'DISCORD' },
    { field: 'Reddit', platform: 'REDDIT', prefix: 'https://reddit.com/user/' },
    { field: 'Website', platform: 'WEBSITE' },
    {
        field: 'Bluesky',
        platform: 'BLUESKY',
        prefix: 'https://bsky.app/profile/',
    },
    { field: 'KICK', platform: 'KICK', prefix: 'https://kick.com/' },
    { field: 'Threads', platform: 'THREADS', prefix: 'https://threads.net/@' },
    { field: 'LinkedIn', platform: 'LINKEDIN' },
]

interface PlayerRecordContext {
    handleCounts: Map<string, number>
    photoMap: Map<string, string>
    slugById: Map<number, string>
    teamIdLookup: Map<string, number>
}

interface PlayerRecords {
    failed: number[]
    nationalities: Map<string, typeof playerNationalities.$inferInsert>
    players: Map<number, typeof players.$inferInsert>
    socialLinks: Map<string, typeof playerSocialLinks.$inferInsert>
    unmappedCountries: Map<string, number>
    unresolvedTeams: Map<string, number>
    withoutPageId: number
}

const countUp = (counts: Map<string, number>, key: string) =>
    counts.set(key, (counts.get(key) ?? 0) + 1)

export function playerRecords(
    rows: PlayerRow[],
    context: PlayerRecordContext
): PlayerRecords {
    const records: PlayerRecords = {
        failed: [],
        nationalities: new Map(),
        players: new Map(),
        socialLinks: new Map(),
        unmappedCountries: new Map(),
        unresolvedTeams: new Map(),
        withoutPageId: 0,
    }

    for (const p of rows) {
        const wikiId = Number(p._pageID)
        if (!wikiId) {
            records.withoutPageId++
            continue
        }
        try {
            addPlayer(records, p, wikiId, context)
            addNationalities(records, p, wikiId)
            addSocialLinks(records, p, wikiId)
        } catch (err) {
            records.failed.push(wikiId)
            log.error(
                { err, player: p.Player, wikiId },
                `Player "${p.Player}" (${wikiId}) failed`
            )
        }
    }

    return records
}

export async function runPlayerSync(deps: Partial<EsportsSyncDeps> = {}) {
    const { cargoExportAll, db, wikiFetch } = { ...defaultSyncDeps, ...deps }
    log.debug('Start')

    const rows = await cargoExportAll(
        { fields: Object.keys(playerRow.shape).join(','), tables: 'Players' },
        playerRow
    )
    log.debug(`Processing ${rows.length} players`)
    await restoreNumericNames(rows, wikiFetch)

    const records = playerRecords(
        rows,
        await loadRecordContext(rows, { cargoExportAll, db })
    )
    const synced = await saveRecords(db, records)

    logUnresolvedTeams(log, records.unresolvedTeams)
    logUnmappedCountries(records.unmappedCountries)
    const { failed, withoutPageId } = records
    log.info(
        { failed: failed.length, synced, withoutPageId },
        `${synced} players synced, ${withoutPageId} rows without a page id, ${failed.length} rows that could not be built`
    )

    await flagWomenLeaguePlayers({ cargoExportAll, db })
}

function addNationalities(
    records: PlayerRecords,
    p: PlayerRow,
    wikiId: number
) {
    const nationalityValues = Array.isArray(p.Nationality)
        ? p.Nationality
        : p.Nationality
          ? [p.Nationality]
          : []
    const countryCandidates = [...nationalityValues, p.Country]
        .map(value => String(value ?? '').trim())
        .filter(Boolean)
    for (const country of countryCandidates) {
        const countryCode = getCountryCode(country)
        if (countryCode)
            records.nationalities.set(`${wikiId}:${countryCode}`, {
                countryCode,
                playerId: wikiId,
            })
        else countUp(records.unmappedCountries, country)
    }
}

function addPlayer(
    records: PlayerRecords,
    p: PlayerRow,
    wikiId: number,
    { handleCounts, photoMap, slugById, teamIdLookup }: PlayerRecordContext
) {
    const teamKey = normalizeWikiKey(p.Team)
    const teamId = teamKey ? (teamIdLookup.get(teamKey) ?? null) : null
    if (teamKey && !teamId) countUp(records.unresolvedTeams, teamKey)
    const legacyDisplayName = normalizeWikiKey(p.ID)
    const wikiPageName = normalizeWikiKey(p._pageName)
    const overviewName = normalizeWikiKey(p.OverviewPage)
    const playerFieldName = normalizeWikiKey(p.Player)

    records.players.set(wikiId, {
        birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
        deathdate: p.Deathdate && p.Deathdate !== '' ? p.Deathdate : null,
        id: wikiId,
        isRetired: !!p.IsRetired,
        photo: resolvePlayerPhoto(p, photoMap, handleCounts),
        realName: p.Name ? decodeHtmlEntities(p.Name) : null,
        role: p.Role?.toUpperCase() || null,
        rosterName: legacyDisplayName || playerFieldName || overviewName,
        slug:
            slugById.get(wikiId) ||
            slugify(
                legacyDisplayName ||
                    playerFieldName ||
                    overviewName ||
                    wikiPageName ||
                    wikiId
            ),
        source: 'fandom',
        teamId,
    })
}

function addSocialLinks(records: PlayerRecords, p: PlayerRow, wikiId: number) {
    for (const sf of SOCIAL_FIELDS) {
        const link = buildSocialLink(p[sf.field], sf.prefix)
        if (!link) continue
        const platform = sf.platform || streamPlatform(link)
        records.socialLinks.set(`${wikiId}:${platform}`, {
            link,
            platform,
            playerId: wikiId,
        })
    }

    const wikiPageName = normalizeWikiKey(p._pageName)
    if (wikiPageName) {
        const link = `https://lol.fandom.com/wiki/${encodeURIComponent(wikiPageName)}`
        records.socialLinks.set(`${wikiId}:LEAGUEPEDIA`, {
            link,
            platform: 'LEAGUEPEDIA',
            playerId: wikiId,
        })
    }
}

async function loadRecordContext(
    rows: PlayerRow[],
    { cargoExportAll, db }: Pick<EsportsSyncDeps, 'cargoExportAll' | 'db'>
) {
    const teamIdLookup = await loadTeamIdLookup({ cargoExportAll, db })
    const playerImageRows = await cargoExportAll(
        {
            fields: PLAYER_IMAGE_FIELDS,
            joinOn: 'PlayerImages.Tournament=Tournaments.OverviewPage',
            tables: 'PlayerImages,Tournaments',
            where: 'PlayerImages.IsProfileImage=1',
        },
        playerImageRow
    )
    log.debug(`Processing ${playerImageRows.length} player image rows`)
    const photoMap = buildPlayerPhotoMap(playerImageRows)
    log.debug(`${photoMap.size} player photo URLs generated`)

    return {
        handleCounts: buildPlayerHandleCounts(rows),
        photoMap,
        slugById: assignPlayerSlugs(rows, await loadPlayerSlugs(db)),
        teamIdLookup,
    }
}

function logUnmappedCountries(unmapped: Map<string, number>) {
    if (unmapped.size === 0) return
    const top = [...unmapped.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
    log.warn(
        { unmappedCountries: unmapped.size },
        `${unmapped.size} nationality names did not map to a country code: ${top.map(([name, n]) => `${name} (${n})`).join(', ')}`
    )
}

async function saveRecords(db: Database, records: PlayerRecords) {
    const savedPlayers = await insertChunked({
        identify: row => ({ playerId: row.id }),
        insert: batch =>
            db
                .insert(players)
                .values(batch)
                .onConflictDoUpdate({
                    set: {
                        ...fromExcluded({
                            birthdate: players.birthdate,
                            deathdate: players.deathdate,
                            isRetired: players.isRetired,
                            photo: players.photo,
                            realName: players.realName,
                            role: players.role,
                            rosterName: players.rosterName,
                            slug: players.slug,
                            source: players.source,
                            teamId: players.teamId,
                        }),
                        updatedAt: new Date(),
                    },
                    target: players.id,
                }),
        log,
        rows: [...records.players.values()],
        what: 'Players',
    })

    const savedPlayerIds = new Set(savedPlayers.map(player => player.id))
    const isSaved = (row: { playerId: number }) =>
        savedPlayerIds.has(row.playerId)
    await insertChunked({
        identify: ({ countryCode, playerId }) => ({ countryCode, playerId }),
        insert: batch =>
            db.insert(playerNationalities).values(batch).onConflictDoNothing(),
        log,
        rows: [...records.nationalities.values()].filter(isSaved),
        what: 'Player nationalities',
    })
    await insertChunked({
        identify: ({ platform, playerId }) => ({ platform, playerId }),
        insert: batch =>
            db
                .insert(playerSocialLinks)
                .values(batch)
                .onConflictDoUpdate({
                    set: fromExcluded({ link: playerSocialLinks.link }),
                    target: [
                        playerSocialLinks.playerId,
                        playerSocialLinks.platform,
                    ],
                }),
        log,
        rows: [...records.socialLinks.values()].filter(isSaved),
        what: 'Player social links',
    })

    return savedPlayers.length
}
