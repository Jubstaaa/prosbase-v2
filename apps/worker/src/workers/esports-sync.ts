import { Worker } from 'bullmq'
import { db, teams, players, playerSocialLinks, teamSocialLinks, leagues, teamLeagues, playerNationalities, summoners } from '@prosbase/db'
import { eq, isNull } from 'drizzle-orm'
import { redis } from '../redis.ts'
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

const TRANSLITERATE_MAP: Record<string, string> = {
    'à':'a','á':'a','â':'a','ã':'a','ä':'a','å':'a','æ':'ae',
    'ç':'c','è':'e','é':'e','ê':'e','ë':'e','ì':'i','í':'i','î':'i','ï':'i',
    'ð':'d','ñ':'n','ò':'o','ó':'o','ô':'o','õ':'o','ö':'o','ø':'o',
    'ù':'u','ú':'u','û':'u','ü':'u','ý':'y','þ':'th','ß':'ss',
    'ğ':'g','ı':'i','ş':'s','ž':'z','č':'c','š':'s','ć':'c','đ':'d',
    'ł':'l','ń':'n','ź':'z','ż':'z','ą':'a','ę':'e','ó':'o','ś':'s',
    'ě':'e','ř':'r','ů':'u','ď':'d','ť':'t','ň':'n',
    'α':'a','β':'b','γ':'g','δ':'d','ε':'e','ζ':'z','η':'e','θ':'th',
}

function transliterate(str: string): string {
    return str.replace(/[^\x00-\x7E]/g, c => TRANSLITERATE_MAP[c] || '')
}

function slugify(name: string | number): string {
    return transliterate(String(name).toLowerCase())
        .replace(/&/g, '-and-')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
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

function wikiImageUrl(filename: string): string {
    const normalized = filename.trim().replace(/\s/g, '_')
    const hash = createHash('md5').update(normalized).digest('hex')
    return `${WIKI_IMAGE_BASE}/${hash[0]}/${hash.substring(0, 2)}/${encodeURIComponent(normalized)}/revision/latest?cb=1`
}

async function resolveImageUrls(filenames: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    const BATCH_SIZE = 50
    const normalizeKey = (s: string) => s.trim().replace(/[_ ]/g, ' ').toLowerCase()
    const normalizedToOriginal = new Map<string, string>()
    for (const f of filenames) {
        normalizedToOriginal.set(normalizeKey(f), f)
    }

    for (let i = 0; i < filenames.length; i += BATCH_SIZE) {
        const batch = filenames.slice(i, i + BATCH_SIZE)
        const titles = batch.map(f => `File:${f.trim().replace(/\s/g, '_')}`).join('|')
        const params = new URLSearchParams({
            action: 'query', titles, prop: 'imageinfo',
            iiprop: 'url', format: 'json',
        })

        try {
            await sleep(REQUEST_DELAY)
            const res = await fetch(`${WIKI_BASE}/api.php?${params}`, {
                headers: { 'User-Agent': USER_AGENT },
            })
            if (!res.ok) continue

            const data = await res.json()
            const pages = data?.query?.pages || {}

            for (const page of Object.values(pages) as any[]) {
                const url = page?.imageinfo?.[0]?.url
                const title = page?.title?.replace('File:', '')
                if (url && title) {
                    const original = normalizedToOriginal.get(normalizeKey(title)) || title
                    result.set(original, url)
                }
            }
        } catch (err: any) {
            console.error(`[ImageResolve] Batch error: ${err.message}`)
        }
    }

    return result
}

function extractYearFromFilename(filename: string): number {
    const match = filename.match(/(20\d{2})/)
    return match ? Number(match[1]) : 0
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
                console.error(`[CargoExport] HTTP ${res.status}`)
                await sleep(10000)
                continue
            }

            const text = await res.text()
            if (!text || text.trim() === '') return []

            try {
                return JSON.parse(text)
            } catch {
                console.error(`[CargoExport] Invalid JSON, length: ${text.length}`)
                await sleep(5000)
                continue
            }
        } catch (err: any) {
            console.error(`[CargoExport] Fetch error: ${err.message}`)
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

async function buildPlayerPhotoMap(imageRows: any[]): Promise<Map<string, string>> {
    const playerBest = new Map<string, { filename: string, year: number }>()

    for (const row of imageRows) {
        const link = row.Link
        const filename = row.FileName ? decodeHtmlEntities(row.FileName) : null
        if (!link || !filename) continue

        const year = extractYearFromFilename(filename)
        const current = playerBest.get(link)

        if (!current || year > current.year) {
            playerBest.set(link, { filename, year })
        }
    }

    const filenames = [...playerBest.values()].map(v => v.filename)
    console.log(`[Sync] Resolving ${filenames.length} player image URLs...`)
    const resolvedUrls = await resolveImageUrls(filenames)
    console.log(`[Sync] Resolved ${resolvedUrls.size} player image URLs`)

    const result = new Map<string, string>()
    for (const [link, { filename }] of playerBest) {
        result.set(link, resolvedUrls.get(filename) || wikiImageUrl(filename))
    }
    return result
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
    { field: 'LinkedIn', platform: 'LINKEDIN' },
]

export const esportsSyncWorker = new Worker(
    'esports-sync',
    async () => {
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log('[Sync] STARTING FULL ESPORTS SYNC (CargoExport)')
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

        // 1. LEAGUES
        const leagueRows = await cargoExportAll(
            'Leagues',
            '_pageID,League,League_Short,Region,Level',
            'IsOfficial="Yes"',
        )

        const leagueNameToId = new Map<string, number>()
        for (const l of leagueRows) {
            try {
                const name = l.League
                const short = l['League Short'] || null
                const region = l.Region || null
                const level = l.Level || null
                const [league] = await db.insert(leagues).values({
                    name, shortName: short,
                    slug: slugify(short || name),
                    regionCode: getRegionCode(region),
                    level,
                }).onConflictDoUpdate({
                    target: leagues.name,
                    set: { shortName: short, slug: slugify(short || name), regionCode: getRegionCode(region), level, updatedAt: new Date() },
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
            '_pageID,OverviewPage,Name,Short,Image,Region,IsDisbanded,Twitter,Website',
        )

        const teamImageFilenames = teamRows.map((t: any) => t.Image ? decodeHtmlEntities(t.Image) : null).filter(Boolean)
        console.log(`[Sync] Resolving ${teamImageFilenames.length} team image URLs...`)
        const teamImageUrls = await resolveImageUrls(teamImageFilenames)
        console.log(`[Sync] Resolved ${teamImageUrls.size} team image URLs`)

        const teamOverviewToId = new Map<string, number>()
        for (const t of teamRows) {
            try {
                const wikiId = Number(t._pageID)
                if (!wikiId) continue

                const imageFile = t.Image ? decodeHtmlEntities(t.Image) : null
                const logo = imageFile ? (teamImageUrls.get(imageFile) || wikiImageUrl(imageFile)) : null
                const teamSlug = slugify(decodeHtmlEntities(t.OverviewPage || t.Name))
                const disbanded = t.IsDisbanded === 'Yes'
                const teamName = decodeHtmlEntities(t.Name)
                const teamShortName = t.Short ? decodeHtmlEntities(t.Short) : null
                await db.insert(teams).values({
                    id: wikiId,
                    name: teamName, shortName: teamShortName,
                    slug: teamSlug,
                    logo, regionCode: getRegionCode(t.Region),
                    isDisbanded: disbanded,
                }).onConflictDoUpdate({
                    target: teams.id,
                    set: { name: teamName, shortName: teamShortName, slug: teamSlug, logo, regionCode: getRegionCode(t.Region), isDisbanded: disbanded, updatedAt: new Date() },
                })

                teamOverviewToId.set(t.OverviewPage || t.Name, wikiId)

                if (t.Twitter) {
                    const link = t.Twitter.startsWith('http') ? t.Twitter : `https://x.com/${t.Twitter}`
                    await db.insert(teamSocialLinks).values({ teamId: wikiId, platform: 'TWITTER', link })
                        .onConflictDoUpdate({ target: [teamSocialLinks.teamId, teamSocialLinks.platform], set: { link } })
                }
                if (t.Website) {
                    await db.insert(teamSocialLinks).values({ teamId: wikiId, platform: 'WEBSITE', link: t.Website })
                        .onConflictDoUpdate({ target: [teamSocialLinks.teamId, teamSocialLinks.platform], set: { link: t.Website } })
                }
                const overviewPage = decodeHtmlEntities(t.OverviewPage || t.Name)
                const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(overviewPage)}`
                await db.insert(teamSocialLinks).values({ teamId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
                    .onConflictDoUpdate({ target: [teamSocialLinks.teamId, teamSocialLinks.platform], set: { link: leaguepediaLink } })
            } catch (err: any) {
                console.error(`[Sync] Team error "${t.Name}":`, err.message?.substring(0, 100))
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

        console.log(`[Sync] rosterRows=${rosterRows.length}, teamMap=${teamOverviewToId.size}, leagueMap=${leagueNameToId.size}`)
        console.log(`[Sync] sample rosters:`, JSON.stringify(rosterRows.slice(0, 5)))
        console.log(`[Sync] sample teamMap keys:`, JSON.stringify([...teamOverviewToId.keys()].slice(0, 10)))
        console.log(`[Sync] sample leagueMap keys:`, JSON.stringify([...leagueNameToId.keys()].slice(0, 10)))
        const hitTeam = rosterRows.filter((r: any) => r.Team && teamOverviewToId.get(r.Team)).slice(0, 3)
        const hitLeague = rosterRows.filter((r: any) => r.League && leagueNameToId.get(r.League)).slice(0, 3)
        console.log(`[Sync] HIT team examples:`, JSON.stringify(hitTeam))
        console.log(`[Sync] HIT league examples:`, JSON.stringify(hitLeague))

        let linkedCount = 0
        const seenPairs = new Set<string>()
        for (const r of rosterRows) {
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
            'PlayerImages',
            'FileName,Link',
            'IsProfileImage=1',
        )
        const playerPhotoMap = await buildPlayerPhotoMap(playerImageRows)
        console.log(`[Sync] ${playerPhotoMap.size} player photo URLs generated`)

        // 5. PLAYERS (with all social media fields)
        const playerRows = await cargoExportAll(
            'Players',
            '_pageID,_pageName,Player,Name,Team,Role,IsRetired,Nationality,Country,Birthdate,Twitter,Facebook,Instagram,Stream,Youtube,Weibo,Discord,Reddit,Website,Bluesky,KICK,Threads,LinkedIn',
        )

        let processed = 0
        for (const p of playerRows) {
            try {
                const wikiId = Number(p._pageID)
                if (!wikiId) continue

                const teamId = teamOverviewToId.get(p.Team) || null
                const realName = p.Name ? decodeHtmlEntities(p.Name) : null
                const playerSlug = slugify(p._pageName || p.Player)
                const photo = playerPhotoMap.get(p._pageName || p.Player) || null

                const retired = p.IsRetired === 'Yes'
                await db.insert(players).values({
                    id: wikiId,
                    rosterName: p.Player, realName,
                    slug: playerSlug,
                    role: p.Role?.toUpperCase() || null, photo,
                    teamId,
                    isRetired: retired,
                    birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                }).onConflictDoUpdate({
                    target: players.id,
                    set: {
                        rosterName: p.Player, realName,
                        slug: playerSlug,
                        role: p.Role?.toUpperCase() || null, photo, teamId,
                        isRetired: retired,
                        birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                        updatedAt: new Date(),
                    },
                })

                let nationalities = (Array.isArray(p.Nationality) ? p.Nationality : (p.Nationality ? [p.Nationality] : [])).filter((n: string) => n && String(n).trim() !== '')
                if (nationalities.length === 0 && p.Country) {
                    nationalities = [p.Country]
                }
                for (const c of nationalities) {
                    const code = getCountryCode(String(c).trim())
                    if (code) {
                        await db.insert(playerNationalities).values({ playerId: wikiId, countryCode: code }).onConflictDoNothing()
                    }
                }

                for (const sf of SOCIAL_FIELDS) {
                    const val = p[sf.field]
                    if (!val || val === '') continue
                    const link = val.startsWith('http') ? val : (sf.prefix ? `${sf.prefix}${val}` : val)
                    const platform = sf.platform || detectStreamPlatform(link)
                    try {
                        await db.insert(playerSocialLinks).values({ playerId: wikiId, platform, link })
                            .onConflictDoUpdate({ target: [playerSocialLinks.playerId, playerSocialLinks.platform], set: { link } })
                    } catch {}
                }

                const wikiPageName = p._pageName || p.Player
                if (wikiPageName) {
                    const leaguepediaLink = `https://lol.fandom.com/wiki/${encodeURIComponent(wikiPageName)}`
                    try {
                        await db.insert(playerSocialLinks).values({ playerId: wikiId, platform: 'LEAGUEPEDIA', link: leaguepediaLink })
                            .onConflictDoUpdate({ target: [playerSocialLinks.playerId, playerSocialLinks.platform], set: { link: leaguepediaLink } })
                    } catch {}
                }
                processed++
            } catch (err: any) {
                console.error(`[Sync] Player error "${p.Player}":`, err.message?.substring(0, 100))
            }
        }
        console.log(`[Sync] ${processed} players synced`)

        // 6. RANDOM ASSIGN SUMMONERS TO PLAYERS
        const allPlayerIds = await db.select({ id: players.id }).from(players)
        const unassigned = await db.select({ id: summoners.id }).from(summoners).where(isNull(summoners.playerId))

        if (allPlayerIds.length > 0 && unassigned.length > 0) {
            const toAssign = Math.min(unassigned.length, allPlayerIds.length * 2)
            let assigned = 0
            for (let i = 0; i < toAssign; i++) {
                const s = unassigned[i]
                const p = allPlayerIds[Math.floor(Math.random() * allPlayerIds.length)]
                await db.update(summoners).set({ playerId: p.id }).where(eq(summoners.id, s.id))
                assigned++
            }
            console.log(`[Sync] Randomly assigned ${assigned} summoners to players`)
        }

        console.log('[Sync] ESPORTS SYNC COMPLETED')
    },
    { connection: redis, concurrency: 1, lockDuration: 600000, lockRenewTime: 300000 },
)
