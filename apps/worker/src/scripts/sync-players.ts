import { db, players, playerSocialLinks, playerNationalities, teams } from '@prosbase/db'
import { createHash } from 'crypto'

const WIKI_BASE = 'https://lol.fandom.com'
const USER_AGENT = 'ProsbaseV2/1.0 (esports-stats-platform; github.com/prosbase)'
const REQUEST_DELAY = 3000
const WIKI_IMAGE_BASE = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'

const TRANSLITERATE_MAP: Record<string, string> = {
    'à':'a','á':'a','â':'a','ã':'a','ä':'a','å':'a','æ':'ae',
    'ç':'c','è':'e','é':'e','ê':'e','ë':'e','ì':'i','í':'i','î':'i','ï':'i',
    'ð':'d','ñ':'n','ò':'o','ó':'o','ô':'o','õ':'o','ö':'o','ø':'o',
    'ù':'u','ú':'u','û':'u','ü':'u','ý':'y','þ':'th','ß':'ss',
    'ğ':'g','ı':'i','ş':'s','ž':'z','č':'c','š':'s','ć':'c','đ':'d',
    'ł':'l','ń':'n','ź':'z','ż':'z','ą':'a','ę':'e','ó':'o','ś':'s',
    'ě':'e','ř':'r','ů':'u','ď':'d','ť':'t','ň':'n',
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
}

function wikiImageUrl(filename: string): string {
    const clean = filename.replace(/^File:/i, '').replace(/ /g, '_')
    const md5 = createHash('md5').update(clean).digest('hex')
    return `${WIKI_IMAGE_BASE}/${md5[0]}/${md5[0]}${md5[1]}/${encodeURIComponent(clean)}`
}

function sleep(ms: number) { return new Promise(resolve => setTimeout(resolve, ms)) }

async function resolveImageUrls(filenames: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    const batchSize = 50
    for (let i = 0; i < filenames.length; i += batchSize) {
        const batch = filenames.slice(i, i + batchSize)
        const params = new URLSearchParams({
            action: 'query', titles: batch.map(f => `File:${f}`).join('|'),
            prop: 'imageinfo', iiprop: 'url', format: 'json',
        })
        try {
            const res = await fetch(`${WIKI_BASE}/api.php?${params}`, { headers: { 'User-Agent': USER_AGENT } })
            const data = await res.json() as any
            for (const page of Object.values(data.query?.pages ?? {}) as any[]) {
                const url = page.imageinfo?.[0]?.url
                if (url) {
                    const title = page.title.replace(/^File:/i, '')
                    result.set(title, url)
                }
            }
        } catch {}
        if (i + batchSize < filenames.length) await sleep(500)
    }
    return result
}

async function cargoExport(tables: string, fields: string, where?: string, joinOn?: string, limit = 5000, offset = 0): Promise<any[]> {
    const params = new URLSearchParams({
        action: 'cargoquery', tables, fields,
        ...(where ? { where } : {}),
        ...(joinOn ? { join_on: joinOn } : {}),
        limit: String(limit), offset: String(offset), format: 'json',
    })
    const res = await fetch(`${WIKI_BASE}/api.php?${params}`, { headers: { 'User-Agent': USER_AGENT } })
    const data = await res.json() as any
    return (data.cargoquery ?? []).map((r: any) => r.title)
}

async function cargoExportAll(tables: string, fields: string, where?: string, joinOn?: string): Promise<any[]> {
    const all: any[] = []
    let offset = 0
    const limit = 500
    while (true) {
        const batch = await cargoExport(tables, fields, where, joinOn, limit, offset)
        all.push(...batch)
        if (batch.length < limit) break
        offset += limit
        await sleep(REQUEST_DELAY)
    }
    return all
}

async function buildPlayerPhotoMap(imageRows: any[]): Promise<Map<string, string>> {
    const latestByPlayer = new Map<string, { filename: string, year: number }>()
    for (const row of imageRows) {
        const link = row.Link
        const filename = row.FileName
        if (!link || !filename) continue
        const yearMatch = filename.match(/(\d{4})/)
        const year = yearMatch ? parseInt(yearMatch[1]) : 0
        const existing = latestByPlayer.get(link)
        if (!existing || year > existing.year) {
            latestByPlayer.set(link, { filename, year })
        }
    }
    const filenames = Array.from(latestByPlayer.values()).map(v => v.filename)
    const urlMap = await resolveImageUrls(filenames)
    const result = new Map<string, string>()
    for (const [playerName, { filename }] of latestByPlayer) {
        const url = urlMap.get(filename) || wikiImageUrl(filename)
        result.set(playerName, url)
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

const COUNTRY_MAP: Record<string, string> = {
    'South Korea': 'KR', 'Korea': 'KR', 'China': 'CN',
    'United States': 'US', 'Canada': 'CA', 'Brazil': 'BR', 'Turkey': 'TR',
    'Vietnam': 'VN', 'Japan': 'JP', 'Australia': 'AU', 'Taiwan': 'TW',
    'Hong Kong': 'HK', 'Denmark': 'DK', 'Sweden': 'SE', 'Poland': 'PL',
    'Germany': 'DE', 'France': 'FR', 'Spain': 'ES', 'United Kingdom': 'GB',
    'Russia': 'RU', 'Netherlands': 'NL', 'Belgium': 'BE', 'Norway': 'NO',
    'Finland': 'FI', 'Portugal': 'PT', 'Italy': 'IT', 'Romania': 'RO',
    'Czech Republic': 'CZ', 'Czechia': 'CZ', 'Hungary': 'HU', 'Greece': 'GR',
    'Philippines': 'PH', 'Singapore': 'SG', 'Thailand': 'TH', 'Indonesia': 'ID',
    'Malaysia': 'MY', 'Mexico': 'MX', 'Argentina': 'AR', 'Chile': 'CL',
    'Colombia': 'CO', 'Peru': 'PE', 'New Zealand': 'NZ', 'Israel': 'IL',
    'Ukraine': 'UA', 'Saudi Arabia': 'SA', 'United Arab Emirates': 'AE',
    'England': 'GB', 'Scotland': 'GB', 'Wales': 'GB',
}

function getCountryCode(country: string | null): string | null {
    if (!country) return null
    return COUNTRY_MAP[country] || null
}

async function main() {
    console.log('[SyncPlayers] Building team map from DB...')
    const teamRows = await db.select({ id: teams.id, slug: teams.slug }).from(teams)
    const teamOverviewToId = new Map<string, number>(teamRows.map(t => [t.slug, t.id]))
    console.log(`[SyncPlayers] ${teamRows.length} teams in DB`)

    console.log('[SyncPlayers] Fetching player images...')
    const playerImageRows = await cargoExportAll('PlayerImages', 'FileName,Link', 'IsProfileImage=1')
    const playerPhotoMap = await buildPlayerPhotoMap(playerImageRows)
    console.log(`[SyncPlayers] ${playerPhotoMap.size} player photos resolved`)

    console.log('[SyncPlayers] Fetching players from Leaguepedia...')
    const playerRows = await cargoExportAll(
        'Players',
        '_pageID,_pageName,Player,Name,Team,Role,IsRetired,Nationality,Country,Birthdate,Twitter,Facebook,Instagram,Stream,Youtube,Weibo,Discord,Reddit,Website,Bluesky,KICK,Threads,LinkedIn',
    )
    console.log(`[SyncPlayers] ${playerRows.length} players fetched`)

    let processed = 0
    for (const p of playerRows) {
        try {
            const wikiId = Number(p._pageID)
            if (!wikiId) continue

            const teamSlug = p.Team ? slugify(p.Team) : null
            const teamId = (teamSlug && teamOverviewToId.get(teamSlug)) || null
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
            if (nationalities.length === 0 && p.Country) nationalities = [p.Country]
            for (const c of nationalities) {
                const code = getCountryCode(String(c).trim())
                if (code) await db.insert(playerNationalities).values({ playerId: wikiId, countryCode: code }).onConflictDoNothing()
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
            if (processed % 500 === 0) console.log(`[SyncPlayers] ${processed}/${playerRows.length} processed...`)
        } catch (err: any) {
            console.error(`[SyncPlayers] Error "${p.Player}":`, err.message?.substring(0, 100))
        }
    }

    console.log(`[SyncPlayers] Done — ${processed} players synced`)
    process.exit(0)
}

main().catch(err => { console.error(err); process.exit(1) })
