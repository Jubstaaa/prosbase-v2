import { db, teams, players, playerSocialLinks, teamSocialLinks, leagues, teamLeagues, playerNationalities } from '@prosbase/db'
import { and, inArray, isNull, sql } from 'drizzle-orm'
import { createHash } from 'crypto'
import { cargoExportAll, wikiFetch } from '../cargo.ts'
import { startGuardedLoop } from '../loop.ts'

const UPSERT_CHUNK = 500
const WIKI_IMAGE_BASE = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'

const REGION_MAP: Record<string, string> = {
    Korea: 'KR',
    'South Korea': 'KR',
    China: 'CN',
    Europe: 'EUW',
    'North America': 'NA',
    Brazil: 'BR',
    Turkey: 'TR',
    Vietnam: 'VN',
    Japan: 'JP',
    Oceania: 'OCE',
    'Latin America': 'LATAM',
    CIS: 'CIS',
    'Asia Pacific': 'APAC',
    EMEA: 'EMEA',
    Americas: 'AM',
    LAN: 'LAN',
    LAS: 'LAS',
    LMS: 'LMS',
    International: 'INT',
}

const COUNTRY_MAP: Record<string, string> = {
    'South Korea': 'KR',
    Korea: 'KR',
    China: 'CN',
    'United States': 'US',
    Canada: 'CA',
    Brazil: 'BR',
    Turkey: 'TR',
    Vietnam: 'VN',
    Japan: 'JP',
    Australia: 'AU',
    Taiwan: 'TW',
    'Hong Kong': 'HK',
    Denmark: 'DK',
    Sweden: 'SE',
    Poland: 'PL',
    Germany: 'DE',
    France: 'FR',
    Spain: 'ES',
    'United Kingdom': 'GB',
    Russia: 'RU',
    Netherlands: 'NL',
    Belgium: 'BE',
    Norway: 'NO',
    Finland: 'FI',
    Portugal: 'PT',
    Italy: 'IT',
    Romania: 'RO',
    'Czech Republic': 'CZ',
    Czechia: 'CZ',
    Hungary: 'HU',
    Greece: 'GR',
    Croatia: 'HR',
    Bulgaria: 'BG',
    Serbia: 'RS',
    Slovakia: 'SK',
    Slovenia: 'SI',
    Lithuania: 'LT',
    Latvia: 'LV',
    Estonia: 'EE',
    Philippines: 'PH',
    Singapore: 'SG',
    Thailand: 'TH',
    Indonesia: 'ID',
    Malaysia: 'MY',
    Mexico: 'MX',
    Argentina: 'AR',
    Chile: 'CL',
    Colombia: 'CO',
    Peru: 'PE',
    'New Zealand': 'NZ',
    Israel: 'IL',
    Lebanon: 'LB',
    Morocco: 'MA',
    Egypt: 'EG',
    India: 'IN',
    Pakistan: 'PK',
    Macau: 'MO',
    Mongolia: 'MN',
    Ukraine: 'UA',
    Belarus: 'BY',
    Iceland: 'IS',
    Ireland: 'IE',
    Austria: 'AT',
    Switzerland: 'CH',
    Luxembourg: 'LU',
    'North Macedonia': 'MK',
    Macedonia: 'MK',
    'Bosnia and Herzegovina': 'BA',
    Bosnia: 'BA',
    Montenegro: 'ME',
    Albania: 'AL',
    Kosovo: 'XK',
    Moldova: 'MD',
    Georgia: 'GE',
    Armenia: 'AM',
    Azerbaijan: 'AZ',
    Kazakhstan: 'KZ',
    Uzbekistan: 'UZ',
    'Saudi Arabia': 'SA',
    'United Arab Emirates': 'AE',
    UAE: 'AE',
    Qatar: 'QA',
    Kuwait: 'KW',
    Bahrain: 'BH',
    Oman: 'OM',
    Jordan: 'JO',
    Iraq: 'IQ',
    Iran: 'IR',
    Syria: 'SY',
    Tunisia: 'TN',
    Algeria: 'DZ',
    Libya: 'LY',
    'South Africa': 'ZA',
    Nigeria: 'NG',
    Kenya: 'KE',
    Ghana: 'GH',
    Cambodia: 'KH',
    Myanmar: 'MM',
    Laos: 'LA',
    'Sri Lanka': 'LK',
    Bangladesh: 'BD',
    Nepal: 'NP',
    Uruguay: 'UY',
    Paraguay: 'PY',
    Bolivia: 'BO',
    Ecuador: 'EC',
    Venezuela: 'VE',
    'Costa Rica': 'CR',
    Panama: 'PA',
    Guatemala: 'GT',
    Honduras: 'HN',
    'El Salvador': 'SV',
    Nicaragua: 'NI',
    'Dominican Republic': 'DO',
    'Puerto Rico': 'PR',
    Cuba: 'CU',
    Jamaica: 'JM',
    'Trinidad and Tobago': 'TT',
    Cyprus: 'CY',
    Malta: 'MT',
    England: 'GB',
    Scotland: 'GB',
    Wales: 'GB',
    'Northern Ireland': 'GB',
    Réunion: 'RE',
    Guadeloupe: 'GP',
    Martinique: 'MQ',
    'French Guiana': 'GF',
    'New Caledonia': 'NC',
}

function getRegionCode(lpRegion: string | null): string | null {
    if (!lpRegion) return null
    return REGION_MAP[lpRegion] || lpRegion.substring(0, 3).toUpperCase()
}

function getCountryCode(country: string | null): string | null {
    if (!country) return null
    return COUNTRY_MAP[country] || null
}

function slugify(name: string | number): string {
    return String(name)
        .normalize('NFKC')
        .toLowerCase()
        .replace(/&/g, '-and-')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
}

function normalizeWikiKey(value: string | null | undefined): string {
    return decodeHtmlEntities(value ?? '')
        .trim()
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
}

const NAME_FIELDS = ['ID', 'Player', '_pageName', 'OverviewPage'] as const

// CargoExport turns numeric-looking values into JSON numbers, so the page "0909" arrives
// as 909. The cargoquery API returns strings; re-read the names of just those rows there.
async function restoreNumericNames(rows: any[]): Promise<void> {
    const affected = rows.filter((row) => NAME_FIELDS.some((field) => typeof row[field] === 'number'))
    for (let index = 0; index < affected.length; index += 50) {
        const batch = affected.slice(index, index + 50)
        const params = new URLSearchParams({
            action: 'cargoquery',
            format: 'json',
            tables: 'Players',
            fields: 'Players._pageID=id,Players.ID=ID,Players.Player=Player,Players._pageName=page,Players.OverviewPage=overview',
            where: `Players._pageID IN (${batch.map((row) => Number(row._pageID)).join(',')})`,
            limit: '500',
        })
        const res = await wikiFetch(`/api.php?${params}`)
        if (!res.ok) continue
        const data = (await res.json()) as { cargoquery?: { title: Record<string, string> }[] }
        const byId = new Map((data.cargoquery ?? []).map(({ title }) => [Number(title.id), title]))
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

function playerBaseSlug(row: any): string {
    return slugify(normalizeWikiKey(row.ID) || normalizeWikiKey(row.Player) || normalizeWikiKey(row.OverviewPage) || row._pageID)
}

function isSlugForBase(slug: string, base: string): boolean {
    return slug === base || (slug.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1)))
}

// Slugs are public URLs. A player keeps theirs while their name still produces it; a new
// or renamed player takes the first free one, checked against every slug in the table
// (manual and mixed-case ones included), not only against this run's rows.
export function assignPlayerSlugs(rows: any[], existing: Map<number, string>): Map<number, string> {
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

function decodeHtmlEntities(str: any): string {
    if (str == null) return ''
    return String(str)
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/&nbsp;/g, ' ')
}

// MediaWiki stores file names with an upper-case first letter, and the hashed path is
// built from that stored name, so "esubaherdyn.jpg" lives under "Esubaherdyn.jpg".
export function wikiImageUrl(filename: string): string {
    const trimmed = filename.trim().replace(/\s/g, '_')
    const normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    const hash = createHash('md5').update(normalized).digest('hex')
    return `${WIKI_IMAGE_BASE}/${hash[0]}/${hash.substring(0, 2)}/${encodeURIComponent(normalized)}`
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

const PLAYER_IMAGE_FIELDS =
    'PlayerImages.FileName=FileName,PlayerImages.Link=Link,PlayerImages.SortDate=SortDate,Tournaments.DateStart=TournamentDate'

// Mirrors Leaguepedia's infobox, which shows the most recent image: the explicit
// SortDate, else the date of the tournament the photo is from, else the filename year.
function photoRecency(row: any, filename: string): string {
    return row.SortDate || row.TournamentDate || filename.match(/20\d{2}/)?.[0] || ''
}

export function buildPlayerPhotoMap(imageRows: any[]): Map<string, string> {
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

function playerHandle(row: any): string {
    return slugify(normalizeWikiKey(row.ID) || normalizeWikiKey(row.Player))
}

export function buildPlayerHandleCounts(rows: any[]): Map<string, number> {
    const counts = new Map<string, number>()
    for (const row of rows) {
        const handle = playerHandle(row)
        if (handle) counts.set(handle, (counts.get(handle) ?? 0) + 1)
    }
    return counts
}

export function resolvePlayerPhoto(row: any, photoMap: Map<string, string>, handleCounts: Map<string, number>): string | null {
    const pageKeys = [normalizeWikiKey(row.OverviewPage), normalizeWikiKey(row._pageName)]
    const handleKeys = handleCounts.get(playerHandle(row)) === 1 ? [normalizeWikiKey(row.Player), normalizeWikiKey(row.ID)] : []
    const keys = [...pageKeys, ...handleKeys].filter(Boolean)

    for (const key of [...keys, ...keys.map((key) => slugify(key))]) {
        const photo = photoMap.get(key)
        if (photo) return photo
    }

    return row.Image ? wikiImageUrl(decodeHtmlEntities(row.Image)) : null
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

// Cargo returns fully numeric handles as JSON numbers rather than strings (e.g.
// FiveToEight's Twitter is 5287052, InternetHulk's Reddit is 1813424), so calling
// string methods on the raw value throws. Normalise before building the URL.
export function buildSocialLink(raw: unknown, prefix?: string): string | null {
    if (raw === undefined || raw === null) return null
    const value = String(raw).trim()
    if (value === '') return null
    if (value.startsWith('http')) return value
    return prefix ? `${prefix}${value}` : value
}

// Leaguepedia has no women's flag, so lolpros' "League for Women & Marginalized Gender"
// is rebuilt from the women-only circuits. Mixed events (Game'Her, CatGirls League) are left out.
const WOMEN_LEAGUES = [
    'League of Legends Game Changers',
    'LCS Game Changers',
    'Nova Series',
    'League Impact Series',
    'Equal Esports Cup',
    'Equal Esports Festival',
    'Coupe des Étoiles',
    'Storm Takeover',
    'PATHFINDERS',
    'Liga Valkyria',
    'DoomFire Valkyria',
    'Red DoomFire Valkyria',
    'GIRLGAMER Challenge',
    'GIRLGAMER Esports Festival',
    'Female Legends',
    'Female Esports League Elite',
    "Women's Esports League",
    'La Coupe Féminine',
    'Super Girl Gamer Pro',
    'Girls Power Championship',
    'LOL Ladies Battle',
    'HKXP Female Invitational',
    "Iron Forum Ladies' Night",
    'LongZhu Gaming Queen Invitational',
]

const SOCIAL_FIELDS: { field: string; platform: string | null; prefix?: string }[] = [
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

async function loadPlayerSlugs(): Promise<Map<number, string>> {
    const rows = await db.select({ id: players.id, slug: players.slug }).from(players)
    return new Map(rows.map((row) => [row.id, row.slug]))
}

async function loadLeagueNameToIdMap() {
    const rows = await db.select({ id: leagues.id, name: leagues.name }).from(leagues)
    const map = new Map<string, number>()
    for (const row of rows) map.set(row.name, row.id)
    return map
}

// Players.Team and TournamentRosters.Team hold the team's wiki page name, which differs
// from its display name when the wiki disambiguates ("LYON (2024 American Team)" vs "LYON").
// Page names win; display names stay as the fallback so a failed Cargo fetch degrades to
// matching on display names instead of unlinking every player.
export function buildTeamIdLookup(dbTeams: { id: number; name: string }[], cargoTeams: any[]) {
    const map = new Map<string, number>()
    for (const row of dbTeams) map.set(normalizeWikiKey(row.name), row.id)
    for (const row of cargoTeams) {
        const id = Number(row._pageID)
        const pageName = normalizeWikiKey(row.OverviewPage)
        if (id && pageName) map.set(pageName, id)
    }
    return map
}

async function loadTeamIdLookup() {
    const dbTeams = await db.select({ id: teams.id, name: teams.name }).from(teams)

    try {
        return buildTeamIdLookup(dbTeams, await cargoExportAll({ tables: 'Teams', fields: '_pageID,OverviewPage' }))
    } catch (error) {
        console.warn('[Sync] Team page names unavailable, falling back to display names:', (error as Error).message)
        return buildTeamIdLookup(dbTeams, [])
    }
}

function logUnresolvedTeams(label: string, unresolved: Map<string, number>) {
    if (unresolved.size === 0) return
    const top = [...unresolved.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
    console.warn(`[${label}] ${unresolved.size} team names did not resolve: ${top.map(([name, n]) => `${name} (${n})`).join(', ')}`)
}

// One bad row must not cost the whole chunk, so a failed chunk is retried row by row.
// Returns how many rows were saved.
export async function insertChunked<T>(label: string, rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
    let saved = 0

    for (let index = 0; index < rows.length; index += UPSERT_CHUNK) {
        const chunk = rows.slice(index, index + UPSERT_CHUNK)

        try {
            await insert(chunk)
            saved += chunk.length
        } catch (chunkError) {
            console.error(`[${label}] Chunk of ${chunk.length} failed, saving row by row:`, (chunkError as Error).message)

            for (const row of chunk) {
                try {
                    await insert([row])
                    saved++
                } catch (error) {
                    console.error(`[${label}] ${JSON.stringify(row)} failed:`, (error as Error).message)
                }
            }
        }
    }

    return saved
}

export async function runLeagueSync() {
    console.log('[Sync:Leagues] START')
    const leagueRows = await cargoExportAll({
        tables: 'Leagues',
        fields: '_pageID,League,League_Short,Region,Level,IsOfficial',
    })

    let synced = 0
    for (const l of leagueRows) {
        try {
            const name = l.League
            const short = l['League Short'] || null
            const region = l.Region || null
            const level = l.Level || null
            const isOfficial = !!l.IsOfficial
            await db
                .insert(leagues)
                .values({
                    name,
                    shortName: short,
                    slug: slugify(short || name),
                    regionCode: getRegionCode(region),
                    level,
                    isOfficial,
                })
                .onConflictDoUpdate({
                    target: leagues.name,
                    set: {
                        shortName: short,
                        slug: slugify(short || name),
                        regionCode: getRegionCode(region),
                        level,
                        isOfficial,
                        updatedAt: new Date(),
                    },
                })
            synced++
        } catch (err: any) {
            console.error(`[Sync:Leagues] League error "${l.League}":`, err.message?.substring(0, 100))
        }
    }

    console.log(`[Sync:Leagues] ${synced} leagues synced`)
}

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
            await insertChunked('Sync:Teams social links', socialLinks, (chunk) =>
                db
                    .insert(teamSocialLinks)
                    .values(chunk)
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

export async function runTeamLeagueSync() {
    console.log('[Sync:TeamLeagues] START')
    const leagueNameToId = await loadLeagueNameToIdMap()
    const teamIdLookup = await loadTeamIdLookup()
    const rosterRows = await cargoExportAll({
        tables: 'TournamentRosters,Tournaments',
        fields: 'TournamentRosters.Team=Team,Tournaments.League=League',
        joinOn: 'TournamentRosters.OverviewPage=Tournaments.OverviewPage',
    })

    const pairs = new Map<string, { teamId: number; leagueId: number }>()
    const unresolvedTeams = new Map<string, number>()
    for (const r of rosterRows) {
        if (!r.Team || !r.League) continue
        const teamKey = normalizeWikiKey(r.Team)
        const teamId = teamIdLookup.get(teamKey)
        if (!teamId) unresolvedTeams.set(teamKey, (unresolvedTeams.get(teamKey) ?? 0) + 1)
        const leagueId = leagueNameToId.get(r.League)
        if (!teamId || !leagueId) continue

        pairs.set(`${teamId}-${leagueId}`, { teamId, leagueId })
    }

    const linkedCount = await insertChunked('Sync:TeamLeagues', [...pairs.values()], (chunk) =>
        db.insert(teamLeagues).values(chunk).onConflictDoNothing(),
    )

    logUnresolvedTeams('Sync:TeamLeagues', unresolvedTeams)
    console.log(`[Sync:TeamLeagues] ${linkedCount} team-league relationships synced`)
}

export async function runPlayerSync() {
    console.log('[Sync:Players] START')
    const teamIdLookup = await loadTeamIdLookup()

    const playerImageRows = await cargoExportAll({
        tables: 'PlayerImages,Tournaments',
        fields: PLAYER_IMAGE_FIELDS,
        where: 'PlayerImages.IsProfileImage=1',
        joinOn: 'PlayerImages.Tournament=Tournaments.OverviewPage',
    })
    console.log(`[Sync:Players] Processing ${playerImageRows.length} player image rows...`)
    const playerPhotoMap = buildPlayerPhotoMap(playerImageRows)
    console.log(`[Sync:Players] ${playerPhotoMap.size} player photo URLs generated`)

    const playerRows = await cargoExportAll({
        tables: 'Players',
        fields: '_pageID,ID,_pageName,OverviewPage,Player,Name,Team,Role,Image,IsRetired,Nationality,Country,Birthdate,Deathdate,Twitter,Facebook,Instagram,Stream,Youtube,Weibo,Discord,Reddit,Website,Bluesky,KICK,Threads,LinkedIn',
    })
    console.log(`[Sync:Players] Processing ${playerRows.length} players...`)
    await restoreNumericNames(playerRows)
    const playerSlugMap = assignPlayerSlugs(playerRows, await loadPlayerSlugs())
    const playerHandleCounts = buildPlayerHandleCounts(playerRows)

    let processed = 0
    const unresolvedTeams = new Map<string, number>()
    const nationalities: (typeof playerNationalities.$inferInsert)[] = []
    // Keyed by player and platform: one statement cannot upsert the same row twice, and
    // a Stream link can resolve to a platform that also has its own field (KICK).
    const socialLinks = new Map<string, typeof playerSocialLinks.$inferInsert>()
    for (let index = 0; index < playerRows.length; index++) {
        const p = playerRows[index]
        if (index > 0 && index % 1000 === 0) {
            console.log(`[Sync:Players] Progress ${index}/${playerRows.length}, ${processed} synced`)
        }
        try {
            const wikiId = Number(p._pageID)
            if (!wikiId) continue

            const teamKey = normalizeWikiKey(p.Team)
            const teamId = teamKey ? (teamIdLookup.get(teamKey) ?? null) : null
            if (teamKey && !teamId) unresolvedTeams.set(teamKey, (unresolvedTeams.get(teamKey) ?? 0) + 1)
            const realName = p.Name ? decodeHtmlEntities(p.Name) : null
            const legacyDisplayName = normalizeWikiKey(p.ID)
            const wikiPageName = normalizeWikiKey(p._pageName)
            const overviewName = normalizeWikiKey(p.OverviewPage)
            const playerFieldName = normalizeWikiKey(p.Player)
            const rosterName = legacyDisplayName || playerFieldName || overviewName
            const playerSlug =
                playerSlugMap.get(wikiId) || slugify(legacyDisplayName || playerFieldName || overviewName || wikiPageName || wikiId)
            const photo = resolvePlayerPhoto(p, playerPhotoMap, playerHandleCounts)

            const retired = !!p.IsRetired
            await db
                .insert(players)
                .values({
                    id: wikiId,
                    source: 'fandom',
                    rosterName,
                    realName,
                    slug: playerSlug,
                    role: p.Role?.toUpperCase() || null,
                    photo,
                    teamId,
                    isRetired: retired,
                    birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                    deathdate: p.Deathdate && p.Deathdate !== '' ? p.Deathdate : null,
                })
                .onConflictDoUpdate({
                    target: players.id,
                    set: {
                        source: 'fandom',
                        rosterName,
                        realName,
                        slug: playerSlug,
                        role: p.Role?.toUpperCase() || null,
                        photo,
                        teamId,
                        isRetired: retired,
                        birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                        deathdate: p.Deathdate && p.Deathdate !== '' ? p.Deathdate : null,
                        updatedAt: new Date(),
                    },
                })

            const nationalityValues = Array.isArray(p.Nationality) ? p.Nationality : p.Nationality ? [p.Nationality] : []
            const countryCandidates = [...nationalityValues, p.Country]
                .filter((value: string) => value && String(value).trim() !== '')
                .map((value: string) => String(value).trim())

            const uniqueCountryCodes = new Set<string>()
            for (const country of countryCandidates) {
                const code = getCountryCode(country)
                if (code) uniqueCountryCodes.add(code)
            }

            for (const countryCode of uniqueCountryCodes) nationalities.push({ playerId: wikiId, countryCode })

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

            processed++
        } catch (err: any) {
            console.error(`[Sync:Players] Player error "${p.Player}"`)
            console.error(err?.stack || err?.message || err)
            if (err?.cause) console.error('[Sync:Players] Player error cause:', err.cause)
        }
    }

    await insertChunked('Sync:Players nationalities', nationalities, (chunk) =>
        db.insert(playerNationalities).values(chunk).onConflictDoNothing(),
    )
    await insertChunked('Sync:Players social links', [...socialLinks.values()], (chunk) =>
        db
            .insert(playerSocialLinks)
            .values(chunk)
            .onConflictDoUpdate({
                target: [playerSocialLinks.playerId, playerSocialLinks.platform],
                set: { link: sql`excluded.link` },
            }),
    )

    logUnresolvedTeams('Sync:Players', unresolvedTeams)
    console.log(`[Sync:Players] ${processed} players synced`)

    await flagWomenLeaguePlayers()
}

const PLAYER_TOURNAMENT_JOIN =
    'TournamentPlayers.OverviewPage=Tournaments.OverviewPage,TournamentPlayers.Link=PlayerRedirects.AllName,PlayerRedirects.OverviewPage=Players.OverviewPage'
const WOMEN_LEAGUE_ID_CHUNK = 100
// One women's event among this many tournaments reads as a stand-in or a wiki slip
// (Dragoon: 1 of 91), not a women's league player.
const SINGLE_WOMEN_EVENT_MAX_TOURNAMENTS = 14

function countPlayingTournaments(rows: any[]) {
    const tournaments = new Map<number, Set<string>>()
    for (const row of rows) {
        if (!row.pageId || !row.Role || String(row.Role).includes('Coach')) continue
        const id = Number(row.pageId)
        tournaments.set(id, (tournaments.get(id) ?? new Set()).add(row.Tournament))
    }
    return new Map([...tournaments].map(([id, pages]) => [id, pages.size]))
}

// A single women's event only counts for a player whose whole tournament history is
// known and short. An unknown total is no evidence either way, and the flag is sticky.
export function selectWomenLeaguePlayerIds(womenCounts: Map<number, number>, totalCounts: Map<number, number>) {
    return [...womenCounts]
        .filter(([id, count]) => count >= 2 || (totalCounts.get(id) ?? Infinity) <= SINGLE_WOMEN_EVENT_MAX_TOURNAMENTS)
        .map(([id]) => id)
}

export async function findWomenLeaguePlayerIds() {
    const tournamentPlayers = {
        tables: 'TournamentPlayers,Tournaments,PlayerRedirects,Players',
        fields: 'Players._pageID=pageId,TournamentPlayers.Role=Role,TournamentPlayers.OverviewPage=Tournament',
        joinOn: PLAYER_TOURNAMENT_JOIN,
    }
    const womenCounts = countPlayingTournaments(
        await cargoExportAll({
            ...tournamentPlayers,
            where: `Tournaments.League IN (${WOMEN_LEAGUES.map((league) => JSON.stringify(league)).join(',')})`,
        }),
    )

    const singleEventIds = [...womenCounts].filter(([, count]) => count === 1).map(([id]) => id)
    const totalCounts = new Map<number, number>()
    for (let index = 0; index < singleEventIds.length; index += WOMEN_LEAGUE_ID_CHUNK) {
        const chunk = singleEventIds.slice(index, index + WOMEN_LEAGUE_ID_CHUNK)
        const counts = countPlayingTournaments(
            await cargoExportAll({
                ...tournamentPlayers,
                where: `Players._pageID IN (${chunk.join(',')})`,
            }),
        )
        for (const [id, count] of counts) totalCounts.set(id, count)
    }

    return selectWomenLeaguePlayerIds(womenCounts, totalCounts)
}

// Only fills players nobody has decided on yet, so a dashboard override survives every sync.
export async function flagWomenLeaguePlayers() {
    const playerIds = await findWomenLeaguePlayerIds()
    if (playerIds.length === 0) return

    const flagged = await db
        .update(players)
        .set({ womenLeague: true })
        .where(and(inArray(players.id, playerIds), isNull(players.womenLeague)))
        .returning({ id: players.id })
    console.log(`[Sync:Players] ${playerIds.length} women's league players, ${flagged.length} newly flagged`)
}

export async function runEsportsSync() {
    await runLeagueSync()
    await runTeamSync()
    await runTeamLeagueSync()
    await runPlayerSync()
}

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000

// Staggered starts keep the four syncs from opening on the wiki at the same moment.
const SYNC_LOOPS = [
    { name: 'leagues', startupDelayMs: 5_000, run: runLeagueSync },
    { name: 'teams', startupDelayMs: 20_000, run: runTeamSync },
    { name: 'teamLeagues', startupDelayMs: 35_000, run: runTeamLeagueSync },
    { name: 'players', startupDelayMs: 50_000, run: runPlayerSync },
]

export function startEsportsSyncLoop() {
    const loops = SYNC_LOOPS.map(({ name, startupDelayMs, run }) =>
        startGuardedLoop({
            name: `esports-sync:${name}`,
            intervalMs: SYNC_INTERVAL_MS,
            startupDelayMs,
            run,
        }),
    )

    return {
        async stop() {
            await Promise.all(loops.map((loop) => loop.stop()))
        },
    }
}
