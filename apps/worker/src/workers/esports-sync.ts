import { db, teams, players, playerSocialLinks, teamSocialLinks, leagues, teamLeagues, playerNationalities } from '@prosbase/db'
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { createHash } from 'crypto'

const WIKI_BASE = 'https://lol.fandom.com'
const USER_AGENT = 'ProsbaseV2/1.0 (esports-stats-platform; github.com/prosbase)'
const REQUEST_DELAY = 3000
const WIKI_IMAGE_BASE = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'

const REGION_MAP: Record<string, string> = {
    'Korea': 'KR', 'South Korea': 'KR', 'China': 'CN', 'Europe': 'EUW',
    'North America': 'NA', 'Brazil': 'BR', 'Turkey': 'TR', 'Vietnam': 'VN',
    'Japan': 'JP', 'Oceania': 'OCE', 'Latin America': 'LATAM', 'CIS': 'CIS',
    'Asia Pacific': 'APAC', 'EMEA': 'EMEA', 'Americas': 'AM',
    'LAN': 'LAN', 'LAS': 'LAS', 'LMS': 'LMS', 'International': 'INT',
}

const COUNTRY_MAP: Record<string, string> = {
    'South Korea': 'KR', 'Korea': 'KR', 'China': 'CN',
    'United States': 'US', 'Canada': 'CA', 'Brazil': 'BR', 'Turkey': 'TR',
    'Vietnam': 'VN', 'Japan': 'JP', 'Australia': 'AU', 'Taiwan': 'TW',
    'Hong Kong': 'HK', 'Denmark': 'DK', 'Sweden': 'SE', 'Poland': 'PL',
    'Germany': 'DE', 'France': 'FR', 'Spain': 'ES', 'United Kingdom': 'GB',
    'Russia': 'RU', 'Netherlands': 'NL', 'Belgium': 'BE', 'Norway': 'NO',
    'Finland': 'FI', 'Portugal': 'PT', 'Italy': 'IT', 'Romania': 'RO',
    'Czech Republic': 'CZ', 'Czechia': 'CZ', 'Hungary': 'HU', 'Greece': 'GR',
    'Croatia': 'HR', 'Bulgaria': 'BG', 'Serbia': 'RS', 'Slovakia': 'SK',
    'Slovenia': 'SI', 'Lithuania': 'LT', 'Latvia': 'LV', 'Estonia': 'EE',
    'Philippines': 'PH', 'Singapore': 'SG', 'Thailand': 'TH', 'Indonesia': 'ID',
    'Malaysia': 'MY', 'Mexico': 'MX', 'Argentina': 'AR', 'Chile': 'CL',
    'Colombia': 'CO', 'Peru': 'PE', 'New Zealand': 'NZ', 'Israel': 'IL',
    'Lebanon': 'LB', 'Morocco': 'MA', 'Egypt': 'EG', 'India': 'IN',
    'Pakistan': 'PK', 'Macau': 'MO', 'Mongolia': 'MN', 'Ukraine': 'UA',
    'Belarus': 'BY', 'Iceland': 'IS', 'Ireland': 'IE', 'Austria': 'AT',
    'Switzerland': 'CH', 'Luxembourg': 'LU',
    'North Macedonia': 'MK', 'Macedonia': 'MK',
    'Bosnia and Herzegovina': 'BA', 'Bosnia': 'BA',
    'Montenegro': 'ME', 'Albania': 'AL', 'Kosovo': 'XK',
    'Moldova': 'MD', 'Georgia': 'GE', 'Armenia': 'AM', 'Azerbaijan': 'AZ',
    'Kazakhstan': 'KZ', 'Uzbekistan': 'UZ',
    'Saudi Arabia': 'SA', 'United Arab Emirates': 'AE', 'UAE': 'AE',
    'Qatar': 'QA', 'Kuwait': 'KW', 'Bahrain': 'BH', 'Oman': 'OM',
    'Jordan': 'JO', 'Iraq': 'IQ', 'Iran': 'IR', 'Syria': 'SY',
    'Tunisia': 'TN', 'Algeria': 'DZ', 'Libya': 'LY',
    'South Africa': 'ZA', 'Nigeria': 'NG', 'Kenya': 'KE', 'Ghana': 'GH',
    'Cambodia': 'KH', 'Myanmar': 'MM', 'Laos': 'LA',
    'Sri Lanka': 'LK', 'Bangladesh': 'BD', 'Nepal': 'NP',
    'Uruguay': 'UY', 'Paraguay': 'PY', 'Bolivia': 'BO',
    'Ecuador': 'EC', 'Venezuela': 'VE', 'Costa Rica': 'CR',
    'Panama': 'PA', 'Guatemala': 'GT', 'Honduras': 'HN',
    'El Salvador': 'SV', 'Nicaragua': 'NI',
    'Dominican Republic': 'DO', 'Puerto Rico': 'PR',
    'Cuba': 'CU', 'Jamaica': 'JM', 'Trinidad and Tobago': 'TT',
    'Cyprus': 'CY', 'Malta': 'MT',
    'England': 'GB', 'Scotland': 'GB', 'Wales': 'GB', 'Northern Ireland': 'GB',
    'Réunion': 'RE', 'Guadeloupe': 'GP', 'Martinique': 'MQ',
    'French Guiana': 'GF', 'New Caledonia': 'NC',
}

function getRegionCode(lpRegion: string | null): string | null {
    if (!lpRegion) return null
    return REGION_MAP[lpRegion] || lpRegion.substring(0, 3).toUpperCase()
}

function getCountryCode(country: string | null): string | null {
    if (!country) return null
    return COUNTRY_MAP[country] || null
}

function sleep(ms: number) { return new Promise((resolve) => setTimeout(resolve, ms)) }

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
        await sleep(REQUEST_DELAY)
        const res = await fetch(`${WIKI_BASE}/api.php?${params}`, { headers: { 'User-Agent': USER_AGENT } })
        if (!res.ok) continue
        const data = await res.json() as { cargoquery?: { title: Record<string, string> }[] }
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
    const pending: { wikiId: number, base: string }[] = []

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
            titles: batch.map(f => `File:${f}`).join('|'),
            prop: 'imageinfo',
            iiprop: 'url',
            format: 'json',
        })
        try {
            const res = await fetch(`${WIKI_BASE}/api.php?${params}`, { headers: { 'User-Agent': USER_AGENT } })
            const data = await res.json() as any
            for (const page of Object.values(data.query?.pages ?? {}) as any[]) {
                const url = page.imageinfo?.[0]?.url
                if (url) {
                    const title = page.title.replace(/^File:/i, '').replace(/_/g, ' ')
                    result.set(title, url)
                    result.set(page.title.replace(/^File:/i, ''), url)
                }
            }
        } catch {}
        if (i + batchSize < filenames.length) await sleep(500)
    }
    return result
}

async function cargoExport(tables: string, fields: string, where?: string, joinOn?: string, limit = 5000, offset = 0): Promise<any[]> {
    const params = new URLSearchParams({
        tables, fields, format: 'json',
        limit: String(limit), offset: String(offset),
    })
    if (where) params.set('where', where)
    if (joinOn) params.set('join_on', joinOn)

    const url = `${WIKI_BASE}/wiki/Special:CargoExport?${params}`

    for (let attempt = 0; attempt < 5; attempt++) {
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': USER_AGENT },
                redirect: 'follow',
            })

            if (res.status === 429) {
                const delay = Math.min(30000 * Math.pow(2, attempt), 300000)
                console.warn(`[CargoExport] 429 rate limited, backing off ${Math.round(delay / 1000)}s`)
                await sleep(delay)
                continue
            }

            if (!res.ok) {
                const body = (await res.text()).slice(0, 500).replace(/\s+/g, ' ').trim()
                console.error(`[CargoExport] HTTP ${res.status} for ${tables} (attempt ${attempt + 1}/5)`)
                console.error(`[CargoExport] URL: ${url}`)
                console.error(`[CargoExport] Content-Type: ${res.headers.get('content-type') || 'unknown'}`)
                if (body) console.error(`[CargoExport] Body preview: ${body}`)
                await sleep(10000)
                continue
            }

            const text = await res.text()
            if (!text || text.trim() === '') return []

            try {
                return JSON.parse(text)
            } catch {
                const preview = text.slice(0, 500).replace(/\s+/g, ' ').trim()
                console.error(`[CargoExport] Invalid JSON for ${tables} (attempt ${attempt + 1}/5), length: ${text.length}`)
                console.error(`[CargoExport] URL: ${url}`)
                console.error(`[CargoExport] Content-Type: ${res.headers.get('content-type') || 'unknown'}`)
                if (preview) console.error(`[CargoExport] Body preview: ${preview}`)
                await sleep(5000)
                continue
            }
        } catch (err: any) {
            console.error(`[CargoExport] Fetch error for ${tables} (attempt ${attempt + 1}/5): ${err.message}`)
            console.error(`[CargoExport] URL: ${url}`)
            await sleep(Math.min(5000 * Math.pow(2, attempt), 60000))
        }
    }

    console.error(`[CargoExport] Failed after 5 attempts for ${tables}`)
    return []
}

async function cargoExportAll(tables: string, fields: string, where?: string, joinOn?: string): Promise<any[]> {
    const results: any[] = []
    let offset = 0
    const limit = 5000

    console.log(`[CargoExport] Fetching ${tables}...`)

    while (true) {
        await sleep(REQUEST_DELAY)
        const batch = await cargoExport(tables, fields, where, joinOn, limit, offset)
        results.push(...batch)
        console.log(`[CargoExport] Got ${batch.length} from ${tables} (Total: ${results.length})`)

        if (batch.length < limit) break
        offset += limit
    }

    return results
}

const PLAYER_IMAGE_FIELDS = 'PlayerImages.FileName=FileName,PlayerImages.Link=Link,PlayerImages.SortDate=SortDate,Tournaments.DateStart=TournamentDate'

// Mirrors Leaguepedia's infobox, which shows the most recent image: the explicit
// SortDate, else the date of the tournament the photo is from, else the filename year.
function photoRecency(row: any, filename: string): string {
    return row.SortDate || row.TournamentDate || filename.match(/20\d{2}/)?.[0] || ''
}

export function buildPlayerPhotoMap(imageRows: any[]): Map<string, string> {
    const playerBest = new Map<string, { filename: string, recency: string }>()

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
    const handleKeys = handleCounts.get(playerHandle(row)) === 1
        ? [normalizeWikiKey(row.Player), normalizeWikiKey(row.ID)]
        : []
    const keys = [...pageKeys, ...handleKeys].filter(Boolean)

    for (const key of [...keys, ...keys.map(key => slugify(key))]) {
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
    'League of Legends Game Changers', 'LCS Game Changers', 'Nova Series', 'League Impact Series',
    'Equal Esports Cup', 'Equal Esports Festival', 'Coupe des Étoiles', 'Storm Takeover', 'PATHFINDERS',
    'Liga Valkyria', 'DoomFire Valkyria', 'Red DoomFire Valkyria', 'GIRLGAMER Challenge',
    'GIRLGAMER Esports Festival', 'Female Legends', 'Female Esports League Elite', "Women's Esports League",
    'La Coupe Féminine', 'Super Girl Gamer Pro', 'Girls Power Championship', 'LOL Ladies Battle',
    'HKXP Female Invitational', "Iron Forum Ladies' Night", 'LongZhu Gaming Queen Invitational',
]

const SOCIAL_FIELDS: { field: string, platform: string | null, prefix?: string }[] = [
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
    { field: 'TikTok', platform: 'TIKTOK', prefix: 'https://tiktok.com/@' },
    { field: 'LinkedIn', platform: 'LINKEDIN' },
]

const TEAM_SOCIAL_FIELDS: { field: string, platform: string, prefix?: string }[] = [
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
// the old behaviour instead of unlinking every player.
export function buildTeamIdLookup(dbTeams: { id: number, name: string }[], cargoTeams: any[]) {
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
    const cargoTeams = await cargoExportAll('Teams', '_pageID,OverviewPage')
    if (cargoTeams.length === 0) console.warn('[Sync] Team page names unavailable, falling back to display names')
    return buildTeamIdLookup(dbTeams, cargoTeams)
}

function logUnresolvedTeams(label: string, unresolved: Map<string, number>) {
    if (unresolved.size === 0) return
    const top = [...unresolved.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
    console.warn(`[${label}] ${unresolved.size} team names did not resolve: ${top.map(([name, n]) => `${name} (${n})`).join(', ')}`)
}

export async function runLeagueSync() {
    console.log('[Sync:Leagues] START')
    const leagueRows = await cargoExportAll(
        'Leagues',
        '_pageID,League,League_Short,Region,Level,IsOfficial',
    )

    let synced = 0
    for (const l of leagueRows) {
        try {
            const name = l.League
            const short = l['League Short'] || null
            const region = l.Region || null
            const level = l.Level || null
            const isOfficial = !!l.IsOfficial
            await db.insert(leagues).values({
                name,
                shortName: short,
                slug: slugify(short || name),
                regionCode: getRegionCode(region),
                level,
                isOfficial,
            }).onConflictDoUpdate({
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
    const teamRows = await cargoExportAll(
        'Teams',
        '_pageID,_pageName,OverviewPage,Name,Short,Image,Region,IsDisbanded,RenamedTo,OrganizationPage,Twitter,Youtube,Facebook,Instagram,Bluesky,Discord,Subreddit,Website,KICK',
    )

    const teamImageFilenames = teamRows.map((t: any) => t.Image ? decodeHtmlEntities(t.Image) : null).filter(Boolean) as string[]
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
            const logo = imageFile ? (teamImageUrls.get(imageFile) || wikiImageUrl(imageFile)) : null
            const teamSlug = teamSlugMap.get(wikiId) || slugify(decodeHtmlEntities(t.OverviewPage || t.Name || wikiId))
            const disbanded = !!t.IsDisbanded
            const renamed = !!(t.RenamedTo && t.RenamedTo.trim() !== '')
            const hasOrganization = !!(t.OrganizationPage && t.OrganizationPage.trim() !== '')
            const teamName = decodeHtmlEntities(t.Name)
            const teamShortName = t.Short ? decodeHtmlEntities(t.Short) : null

            await db.insert(teams).values({
                id: wikiId,
                name: teamName,
                shortName: teamShortName,
                slug: teamSlug,
                logo,
                regionCode: getRegionCode(t.Region),
                isDisbanded: disbanded,
                isRenamed: renamed,
                hasOrganization,
            }).onConflictDoUpdate({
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

            for (const sf of TEAM_SOCIAL_FIELDS) {
                const link = buildSocialLink(t[sf.field], sf.prefix)
                if (!link) continue
                try {
                    await db.insert(teamSocialLinks).values({ teamId: wikiId, platform: sf.platform, link })
                        .onConflictDoUpdate({ target: [teamSocialLinks.teamId, teamSocialLinks.platform], set: { link } })
                } catch {}
            }

            const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(decodeHtmlEntities(t.OverviewPage || t.Name))}`
            await db.insert(teamSocialLinks).values({ teamId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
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
    const rosterRows = await cargoExportAll(
        'TournamentRosters,Tournaments',
        'TournamentRosters.Team=Team,Tournaments.League=League',
        undefined,
        'TournamentRosters.OverviewPage=Tournaments.OverviewPage',
    )

    let linkedCount = 0
    const seenPairs = new Set<string>()
    const unresolvedTeams = new Map<string, number>()
    for (let index = 0; index < rosterRows.length; index++) {
        const r = rosterRows[index]
        if (index > 0 && index % 5000 === 0) {
            console.log(`[Sync:TeamLeagues] Progress ${index}/${rosterRows.length}, ${linkedCount} linked`)
        }
        if (!r.Team || !r.League) continue
        const teamKey = normalizeWikiKey(r.Team)
        const teamId = teamIdLookup.get(teamKey)
        if (!teamId) unresolvedTeams.set(teamKey, (unresolvedTeams.get(teamKey) ?? 0) + 1)
        const leagueId = leagueNameToId.get(r.League)
        if (!teamId || !leagueId) continue

        const key = `${teamId}-${leagueId}`
        if (seenPairs.has(key)) continue
        seenPairs.add(key)

        try {
            await db.insert(teamLeagues).values({ teamId, leagueId }).onConflictDoNothing()
            linkedCount++
        } catch {}
    }

    logUnresolvedTeams('Sync:TeamLeagues', unresolvedTeams)
    console.log(`[Sync:TeamLeagues] ${linkedCount} team-league relationships synced`)
}

export async function runPlayerSync() {
    console.log('[Sync:Players] START')
    const teamIdLookup = await loadTeamIdLookup()

    const playerImageRows = await cargoExportAll(
        'PlayerImages,Tournaments',
        PLAYER_IMAGE_FIELDS,
        'PlayerImages.IsProfileImage=1',
        'PlayerImages.Tournament=Tournaments.OverviewPage',
    )
    console.log(`[Sync:Players] Processing ${playerImageRows.length} player image rows...`)
    const playerPhotoMap = buildPlayerPhotoMap(playerImageRows)
    console.log(`[Sync:Players] ${playerPhotoMap.size} player photo URLs generated`)

    const playerRows = await cargoExportAll(
        'Players',
        '_pageID,ID,_pageName,OverviewPage,Player,Name,Team,Role,Image,IsRetired,Nationality,Country,Birthdate,Deathdate,Twitter,Facebook,Instagram,Stream,Youtube,Weibo,Discord,Reddit,Website,Bluesky,KICK,Threads,LinkedIn',
    )
    console.log(`[Sync:Players] Processing ${playerRows.length} players...`)
    await restoreNumericNames(playerRows)
    const playerSlugMap = assignPlayerSlugs(playerRows, await loadPlayerSlugs())
    const playerHandleCounts = buildPlayerHandleCounts(playerRows)

    let processed = 0
    const unresolvedTeams = new Map<string, number>()
    for (let index = 0; index < playerRows.length; index++) {
        const p = playerRows[index]
        if (index > 0 && index % 1000 === 0) {
            console.log(`[Sync:Players] Progress ${index}/${playerRows.length}, ${processed} synced`)
        }
        try {
            const wikiId = Number(p._pageID)
            if (!wikiId) continue

            const teamKey = normalizeWikiKey(p.Team)
            const teamId = teamKey ? teamIdLookup.get(teamKey) ?? null : null
            if (teamKey && !teamId) unresolvedTeams.set(teamKey, (unresolvedTeams.get(teamKey) ?? 0) + 1)
            const realName = p.Name ? decodeHtmlEntities(p.Name) : null
            const legacyDisplayName = normalizeWikiKey(p.ID)
            const wikiPageName = normalizeWikiKey(p._pageName)
            const overviewName = normalizeWikiKey(p.OverviewPage)
            const playerFieldName = normalizeWikiKey(p.Player)
            const rosterName = legacyDisplayName || playerFieldName || overviewName
            const playerSlug = playerSlugMap.get(wikiId) || slugify(legacyDisplayName || playerFieldName || overviewName || wikiPageName || wikiId)
            const photo = resolvePlayerPhoto(p, playerPhotoMap, playerHandleCounts)

            const retired = !!p.IsRetired
            await db.insert(players).values({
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
            }).onConflictDoUpdate({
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

            const nationalityValues = Array.isArray(p.Nationality) ? p.Nationality : (p.Nationality ? [p.Nationality] : [])
            const countryCandidates = [...nationalityValues, p.Country]
                .filter((value: string) => value && String(value).trim() !== '')
                .map((value: string) => String(value).trim())

            const uniqueCountryCodes = new Set<string>()
            for (const country of countryCandidates) {
                const code = getCountryCode(country)
                if (code) uniqueCountryCodes.add(code)
            }

            for (const countryCode of uniqueCountryCodes) {
                await db.insert(playerNationalities).values({ playerId: wikiId, countryCode }).onConflictDoNothing()
            }

            for (const sf of SOCIAL_FIELDS) {
                const link = buildSocialLink(p[sf.field], sf.prefix)
                if (!link) continue
                const platform = sf.platform || detectStreamPlatform(link)
                try {
                    await db.insert(playerSocialLinks).values({ playerId: wikiId, platform, link })
                        .onConflictDoUpdate({ target: [playerSocialLinks.playerId, playerSocialLinks.platform], set: { link } })
                } catch {}
            }

            if (wikiPageName) {
                const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(wikiPageName)}`
                try {
                    await db.insert(playerSocialLinks).values({ playerId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
                        .onConflictDoUpdate({ target: [playerSocialLinks.playerId, playerSocialLinks.platform], set: { link: leaguepediaLink } })
                } catch {}
            }

            processed++
        } catch (err: any) {
            console.error(`[Sync:Players] Player error "${p.Player}"`)
            console.error(err?.stack || err?.message || err)
            if (err?.cause) console.error('[Sync:Players] Player error cause:', err.cause)
        }
    }

    logUnresolvedTeams('Sync:Players', unresolvedTeams)
    console.log(`[Sync:Players] ${processed} players synced`)

    await flagWomenLeaguePlayers()
}

const PLAYER_TOURNAMENT_JOIN = 'TournamentPlayers.OverviewPage=Tournaments.OverviewPage,TournamentPlayers.Link=PlayerRedirects.AllName,PlayerRedirects.OverviewPage=Players.OverviewPage'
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

export async function findWomenLeaguePlayerIds() {
    const womenCounts = countPlayingTournaments(await cargoExportAll(
        'TournamentPlayers,Tournaments,PlayerRedirects,Players',
        'Players._pageID=pageId,TournamentPlayers.Role=Role,TournamentPlayers.OverviewPage=Tournament',
        `Tournaments.League IN (${WOMEN_LEAGUES.map((league) => JSON.stringify(league)).join(',')})`,
        PLAYER_TOURNAMENT_JOIN,
    ))

    const singleEventIds = [...womenCounts].filter(([, count]) => count === 1).map(([id]) => id)
    const totalCounts = new Map<number, number>()
    for (let index = 0; index < singleEventIds.length; index += WOMEN_LEAGUE_ID_CHUNK) {
        const chunk = singleEventIds.slice(index, index + WOMEN_LEAGUE_ID_CHUNK)
        const counts = countPlayingTournaments(await cargoExportAll(
            'TournamentPlayers,Tournaments,PlayerRedirects,Players',
            'Players._pageID=pageId,TournamentPlayers.Role=Role,TournamentPlayers.OverviewPage=Tournament',
            `Players._pageID IN (${chunk.join(',')})`,
            PLAYER_TOURNAMENT_JOIN,
        ))
        for (const [id, count] of counts) totalCounts.set(id, count)
    }

    return [...womenCounts]
        .filter(([id, count]) => count >= 2 || (totalCounts.get(id) ?? 1) <= SINGLE_WOMEN_EVENT_MAX_TOURNAMENTS)
        .map(([id]) => id)
}

// Only fills players nobody has decided on yet, so a dashboard override survives every sync.
export async function flagWomenLeaguePlayers() {
    const playerIds = await findWomenLeaguePlayerIds()
    if (playerIds.length === 0) return

    const flagged = await db.update(players)
        .set({ womenLeague: true })
        .where(and(inArray(players.id, playerIds), isNull(players.womenLeague)))
        .returning({ id: players.id })
    console.log(`[Sync:Players] ${playerIds.length} women's league players, ${flagged.length} newly flagged`)
}

export async function runEsportsSync() {
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log('[Sync] STARTING FULL ESPORTS SYNC (CargoExport)')
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

        // 1. LEAGUES
        const leagueRows = await cargoExportAll(
            'Leagues',
            '_pageID,League,League_Short,Region,Level,IsOfficial',
        )

        const leagueNameToId = new Map<string, number>()
        for (const l of leagueRows) {
            try {
                const name = l.League
                const short = l['League Short'] || null
                const region = l.Region || null
                const level = l.Level || null
                const isOfficial = !!l.IsOfficial
                const [league] = await db.insert(leagues).values({
                    name, shortName: short,
                    slug: slugify(short || name),
                    regionCode: getRegionCode(region),
                    level, isOfficial,
                }).onConflictDoUpdate({
                    target: leagues.name,
                    set: { shortName: short, slug: slugify(short || name), regionCode: getRegionCode(region), level, isOfficial, updatedAt: new Date() },
                }).returning({ id: leagues.id })

                if (league) leagueNameToId.set(name, league.id)
            } catch (err: any) {
                console.error(`[Sync] League error "${l.League}":`, err.message?.substring(0, 100))
            }
        }
        console.log(`[Sync] ${leagueNameToId.size} leagues synced`)

        // 2. TEAMS
        const teamRows = await cargoExportAll(
            'Teams',
            '_pageID,_pageName,OverviewPage,Name,Short,Image,Region,IsDisbanded,RenamedTo,OrganizationPage,Twitter,Youtube,Facebook,Instagram,Bluesky,Discord,Subreddit,Website,KICK',
        )

        const teamImageFilenames = teamRows.map((t: any) => t.Image ? decodeHtmlEntities(t.Image) : null).filter(Boolean) as string[]
        console.log(`[Sync] Resolving ${teamImageFilenames.length} team image URLs...`)
        const teamImageUrls = await resolveImageUrls(teamImageFilenames)
        console.log(`[Sync] Resolved ${teamImageUrls.size} team image URLs`)
        const teamSlugMap = buildUniqueTeamSlugMap(teamRows)

        const TEAM_SOCIAL_FIELDS: { field: string, platform: string, prefix?: string }[] = [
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

        const teamOverviewToId = new Map<string, number>()
        for (const t of teamRows) {
            try {
                const wikiId = Number(t._pageID)
                if (!wikiId) continue

                const imageFile = t.Image ? decodeHtmlEntities(t.Image) : null
                const logo = imageFile ? (teamImageUrls.get(imageFile) || wikiImageUrl(imageFile)) : null
                const teamSlug = teamSlugMap.get(wikiId) || slugify(decodeHtmlEntities(t.OverviewPage || t.Name || wikiId))
                const disbanded = !!t.IsDisbanded
                const renamed = !!(t.RenamedTo && t.RenamedTo.trim() !== '')
                const hasOrganization = !!(t.OrganizationPage && t.OrganizationPage.trim() !== '')
                const teamName = decodeHtmlEntities(t.Name)
                const teamShortName = t.Short ? decodeHtmlEntities(t.Short) : null
                await db.insert(teams).values({
                    id: wikiId,
                    name: teamName, shortName: teamShortName,
                    slug: teamSlug,
                    logo, regionCode: getRegionCode(t.Region),
                    isDisbanded: disbanded,
                    isRenamed: renamed,
                    hasOrganization,
                }).onConflictDoUpdate({
                    target: teams.id,
                    set: { name: teamName, shortName: teamShortName, slug: teamSlug, logo, regionCode: getRegionCode(t.Region), isDisbanded: disbanded, isRenamed: renamed, hasOrganization, updatedAt: new Date() },
                })

                teamOverviewToId.set(t.OverviewPage || t.Name, wikiId)

                for (const sf of TEAM_SOCIAL_FIELDS) {
                    const link = buildSocialLink(t[sf.field], sf.prefix)
                    if (!link) continue
                    try {
                        await db.insert(teamSocialLinks).values({ teamId: wikiId, platform: sf.platform, link })
                            .onConflictDoUpdate({ target: [teamSocialLinks.teamId, teamSocialLinks.platform], set: { link } })
                    } catch {}
                }
                const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(decodeHtmlEntities(t.OverviewPage || t.Name))}`
                await db.insert(teamSocialLinks).values({ teamId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
                    .onConflictDoUpdate({ target: [teamSocialLinks.teamId, teamSocialLinks.platform], set: { link: leaguepediaLink } })
            } catch (err: any) {
                console.error(`[Sync] Team error "${t.Name}"`)
                console.error(err?.stack || err?.message || err)
                if (err?.cause) {
                    console.error('[Sync] Team error cause:', err.cause)
                }
            }
        }
        console.log(`[Sync] ${teamOverviewToId.size} teams synced`)

        // 3. TEAM-LEAGUE RELATIONSHIPS
        console.log('[Sync] Fetching team-league relationships...')
        const rosterRows = await cargoExportAll(
            'TournamentRosters,Tournaments',
            'TournamentRosters.Team=Team,Tournaments.League=League',
            undefined,
            'TournamentRosters.OverviewPage=Tournaments.OverviewPage',
        )
        console.log(`[Sync] Processing ${rosterRows.length} team-league relationships...`)


        let linkedCount = 0
        const seenPairs = new Set<string>()
        for (let index = 0; index < rosterRows.length; index++) {
            const r = rosterRows[index]
            if (index > 0 && index % 5000 === 0) {
                console.log(`[Sync] Team-league progress: ${index}/${rosterRows.length} rows, ${linkedCount} linked`)
            }
            if (!r.Team || !r.League) continue
            const teamId = teamOverviewToId.get(r.Team)
            const leagueId = leagueNameToId.get(r.League)
            if (!teamId || !leagueId) continue

            const key = `${teamId}-${leagueId}`
            if (seenPairs.has(key)) continue
            seenPairs.add(key)

            try {
                await db.insert(teamLeagues).values({ teamId, leagueId }).onConflictDoNothing()
                linkedCount++
            } catch {}
        }
        console.log(`[Sync] ${linkedCount} team-league relationships synced`)

        // 4. PLAYER IMAGES (from PlayerImages table - pick most recent per player, generate URL via MD5)
        console.log('[Sync] Fetching player images...')
        const playerImageRows = await cargoExportAll(
            'PlayerImages,Tournaments',
            PLAYER_IMAGE_FIELDS,
            'PlayerImages.IsProfileImage=1',
            'PlayerImages.Tournament=Tournaments.OverviewPage',
        )
        console.log(`[Sync] Processing ${playerImageRows.length} player image rows...`)
        const playerPhotoMap = buildPlayerPhotoMap(playerImageRows)
        console.log(`[Sync] ${playerPhotoMap.size} player photo URLs generated`)

        // 5. PLAYERS (with all social media fields)
        console.log('[Sync] Fetching players...')
        const playerRows = await cargoExportAll(
            'Players',
            '_pageID,ID,_pageName,OverviewPage,Player,Name,Team,Role,Image,IsRetired,Nationality,Country,Birthdate,Deathdate,Twitter,Facebook,Instagram,Stream,Youtube,Weibo,Discord,Reddit,Website,Bluesky,KICK,Threads,LinkedIn',
        )
        console.log(`[Sync] Processing ${playerRows.length} players...`)
        await restoreNumericNames(playerRows)
        const playerSlugMap = assignPlayerSlugs(playerRows, await loadPlayerSlugs())
        const playerHandleCounts = buildPlayerHandleCounts(playerRows)

        let processed = 0
        for (let index = 0; index < playerRows.length; index++) {
            const p = playerRows[index]
            if (index > 0 && index % 1000 === 0) {
                console.log(`[Sync] Player progress: ${index}/${playerRows.length} rows, ${processed} synced`)
            }
            try {
                const wikiId = Number(p._pageID)
                if (!wikiId) continue

                const teamId = teamOverviewToId.get(p.Team) || null
                const realName = p.Name ? decodeHtmlEntities(p.Name) : null
                const legacyDisplayName = normalizeWikiKey(p.ID)
                const wikiPageName = normalizeWikiKey(p._pageName)
                const overviewName = normalizeWikiKey(p.OverviewPage)
                const playerFieldName = normalizeWikiKey(p.Player)
                const rosterName = legacyDisplayName || playerFieldName || overviewName
                const playerSlug = playerSlugMap.get(wikiId) || slugify(legacyDisplayName || playerFieldName || overviewName || wikiPageName || wikiId)
                const photo = resolvePlayerPhoto(p, playerPhotoMap, playerHandleCounts)

                const retired = !!p.IsRetired
                await db.insert(players).values({
                    id: wikiId,
                    source: 'fandom',
                    rosterName, realName,
                    slug: playerSlug,
                    role: p.Role?.toUpperCase() || null, photo,
                    teamId,
                    isRetired: retired,
                    birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                    deathdate: p.Deathdate && p.Deathdate !== '' ? p.Deathdate : null,
                }).onConflictDoUpdate({
                    target: players.id,
                    set: {
                        source: 'fandom',
                        rosterName, realName,
                        slug: playerSlug,
                        role: p.Role?.toUpperCase() || null, photo, teamId,
                        isRetired: retired,
                        birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                        deathdate: p.Deathdate && p.Deathdate !== '' ? p.Deathdate : null,
                        updatedAt: new Date(),
                    },
                })

                const nationalityValues = Array.isArray(p.Nationality)
                    ? p.Nationality
                    : (p.Nationality ? [p.Nationality] : [])
                const countryCandidates = [...nationalityValues, p.Country]
                    .filter((value: string) => value && String(value).trim() !== '')
                    .map((value: string) => String(value).trim())

                const uniqueCountryCodes = new Set<string>()

                for (const country of countryCandidates) {
                    const code = getCountryCode(country)
                    if (code) {
                        uniqueCountryCodes.add(code)
                    }
                }

                for (const countryCode of uniqueCountryCodes) {
                    await db.insert(playerNationalities).values({ playerId: wikiId, countryCode }).onConflictDoNothing()
                }

                for (const sf of SOCIAL_FIELDS) {
                    const link = buildSocialLink(p[sf.field], sf.prefix)
                    if (!link) continue
                    const platform = sf.platform || detectStreamPlatform(link)
                    try {
                        await db.insert(playerSocialLinks).values({ playerId: wikiId, platform, link })
                            .onConflictDoUpdate({ target: [playerSocialLinks.playerId, playerSocialLinks.platform], set: { link } })
                    } catch {}
                }

                if (wikiPageName) {
                    const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(wikiPageName)}`
                    try {
                        await db.insert(playerSocialLinks).values({ playerId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
                            .onConflictDoUpdate({ target: [playerSocialLinks.playerId, playerSocialLinks.platform], set: { link: leaguepediaLink } })
                    } catch {}
                }
                processed++
            } catch (err: any) {
                console.error(`[Sync] Player error "${p.Player}"`)
                console.error(err?.stack || err?.message || err)
                if (err?.cause) {
                    console.error('[Sync] Player error cause:', err.cause)
                }
            }
        }
        console.log(`[Sync] ${processed} players synced`)

        console.log('[Sync] ESPORTS SYNC COMPLETED')
}

const esportsSyncRunning = {
    leagues: false,
    teams: false,
    teamLeagues: false,
    players: false,
}

function startNamedLoop(
    name: keyof typeof esportsSyncRunning,
    startupDelayMs: number,
    intervalMs: number,
    runner: () => Promise<void>,
) {
    const run = async (reason: string) => {
        if (esportsSyncRunning[name]) {
            console.log(`[esports-sync:${name}] Skip ${reason}, sync already running`)
            return
        }

        esportsSyncRunning[name] = true
        console.log(`[esports-sync:${name}] Triggered: ${reason}`)
        try {
            await runner()
        } catch (err: any) {
            console.error(`[esports-sync:${name}] Sync failed`)
            console.error(err?.stack || err?.message || err)
        } finally {
            esportsSyncRunning[name] = false
        }
    }

    setTimeout(() => void run('startup'), startupDelayMs)
    setInterval(() => void run('24h interval'), intervalMs)
}

export function startEsportsSyncLoop() {
    startNamedLoop('leagues', 5_000, 24 * 60 * 60 * 1000, runLeagueSync)
    startNamedLoop('teams', 20_000, 24 * 60 * 60 * 1000, runTeamSync)
    startNamedLoop('teamLeagues', 35_000, 24 * 60 * 60 * 1000, runTeamLeagueSync)
    startNamedLoop('players', 50_000, 24 * 60 * 60 * 1000, runPlayerSync)
}
