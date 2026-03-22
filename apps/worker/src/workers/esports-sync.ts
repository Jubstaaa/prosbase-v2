import { Worker } from 'bullmq'
import { db, teams, players, socialMediaLinks, leagues, teamLeagues, playerNationalities } from '@prosbase/db'
import { eq, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'

const WIKI_API = 'https://lol.fandom.com/api.php'
const USER_AGENT = 'Prosbase/2.0 (https://prosbase.com; contact@prosbase.com) SyncWorker/1.0'
const DELAY_MS = 5000

const REGION_MAP: Record<string, string> = {
    'Korea': 'KR', 'South Korea': 'KR', 'China': 'CN', 'Europe': 'EUW',
    'North America': 'NA', 'Brazil': 'BR', 'Turkey': 'TR', 'Vietnam': 'VN',
    'Japan': 'JP', 'Oceania': 'OCE', 'Latin America': 'LATAM', 'CIS': 'CIS',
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

function slugify(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

async function resolveImageUrls(filenames: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    const validFiles = filenames.filter(f => f && f !== '' && f !== 'None')
    if (validFiles.length === 0) return result

    const batches: string[][] = []
    for (let i = 0; i < validFiles.length; i += 50) {
        batches.push(validFiles.slice(i, i + 50))
    }

    for (const batch of batches) {
        const titles = batch.map(f => `File:${f.trim().replace(/\s/g, '_')}`).join('|')
        const params = new URLSearchParams({
            action: 'query', titles, prop: 'imageinfo', iiprop: 'url', format: 'json',
        })

        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                await sleep(DELAY_MS)
                const res = await fetch(`${WIKI_API}?${params}`, { headers: { 'User-Agent': USER_AGENT } })
                if (res.status === 429) { await sleep(30000); continue }

                const data = await res.json()
                if (data.error?.code === 'ratelimited') { await sleep(30000); continue }

                const pages = data.query?.pages ?? {}
                for (const page of Object.values(pages) as any[]) {
                    if (page.imageinfo?.[0]?.url) {
                        const originalFilename = page.title?.replace('File:', '')?.replace(/_/g, ' ')
                        for (const f of batch) {
                            if (f.trim().replace(/\s/g, '_') === originalFilename?.replace(/\s/g, '_') ||
                                f.trim() === originalFilename) {
                                result.set(f, page.imageinfo[0].url)
                            }
                        }
                    }
                }
                break
            } catch (err: any) {
                console.error(`[Cargo] Image resolve error: ${err.message}`)
                await sleep(5000)
            }
        }
    }

    console.log(`[Cargo] Resolved ${result.size}/${validFiles.length} image URLs`)
    return result
}

async function cargoQueryAll(tables: string, fields: string, where?: string): Promise<any[]> {
    const results: any[] = []
    let offset = 0
    const limit = 500

    console.log(`[Cargo] Fetching ${tables}...`)

    while (true) {
        const params = new URLSearchParams({
            action: 'cargoquery', tables, fields, limit: String(limit), offset: String(offset), format: 'json', origin: '*',
        })
        if (where) params.set('where', where)

        let success = false
        for (let attempt = 0; attempt < 5; attempt++) {
            await sleep(DELAY_MS)
            try {
                const res = await fetch(`${WIKI_API}?${params}`, { headers: { 'User-Agent': USER_AGENT } })

                if (res.status === 429) {
                    console.warn(`[Cargo] Rate limited, waiting 30s...`)
                    await sleep(30000)
                    continue
                }

                const data = await res.json()
                if (data.error?.code === 'ratelimited') {
                    console.warn(`[Cargo] JSON Rate Limit, waiting 30s...`)
                    await sleep(30000)
                    continue
                }

                if (data.error) {
                    console.error(`[Cargo] API Error: ${data.error.info}`)
                    await sleep(10000)
                    continue
                }

                const batch = (data.cargoquery ?? []).map((r: any) => r.title)
                results.push(...batch)
                success = true
                console.log(`[Cargo] Fetched ${batch.length} ${tables} (Total: ${results.length})`)

                if (batch.length < limit) return results
                break
            } catch (err: any) {
                console.error(`[Cargo] Fetch error: ${err.message}`)
                await sleep(5000)
            }
        }

        if (!success) {
            console.error(`[Cargo] Failed after 5 attempts for ${tables}. Stopping.`)
            break
        }

        offset += limit
    }
    return results
}

export const esportsSyncWorker = new Worker(
    'esports-sync',
    async () => {
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log('[Sync] STARTING FULL ESPORTS SYNC')
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

        // 1. LEAGUES
        const leagueRows = await cargoQueryAll('Leagues', '_pageID=id,League=name,League_Short=short,Region=region,_pageName=slug')
        const leagueIdMap = new Map<string, number>()
        for (const l of leagueRows) {
            try {
                const [league] = await db.insert(leagues).values({
                    name: l.name, shortName: l.short || null,
                    slug: slugify(l.slug || l.name), logo: null,
                    regionCode: getRegionCode(l.region),
                }).onConflictDoUpdate({
                    target: leagues.name,
                    set: { shortName: l.short || null, regionCode: getRegionCode(l.region), updatedAt: new Date() },
                }).returning({ id: leagues.id })

                if (league) leagueIdMap.set(l.name, league.id)
            } catch (err: any) {
                console.error(`[Sync] League insert error for "${l.name}":`, err.message?.substring(0, 100))
            }
        }
        console.log(`[Sync] ${leagueIdMap.size} leagues synced`)

        // 2. TEAMS
        const teamRows = await cargoQueryAll(
            'Teams',
            'Teams._pageID=id,Teams.OverviewPage,Teams.Name,Teams.Short,Teams.Image,Teams.Region,Teams.Twitter,Teams.Website',
            'Teams.IsDisbanded="No"',
        )

        const teamImageFiles = teamRows.map(t => t.Image).filter(Boolean)
        const teamImageMap = await resolveImageUrls(teamImageFiles)

        for (const t of teamRows) {
            try {
                const logo = teamImageMap.get(t.Image) || null
                const teamSlug = slugify(t.OverviewPage || t.Name)
                const [team] = await db.insert(teams).values({
                    name: t.Name, shortName: t.Short || null,
                    slug: teamSlug,
                    logo, regionCode: getRegionCode(t.Region),
                }).onConflictDoUpdate({
                    target: teams.slug,
                    set: { name: t.Name, logo, regionCode: getRegionCode(t.Region), updatedAt: new Date() },
                }).returning({ id: teams.id })

                if (team) {
                    if (t.Twitter) {
                        const link = t.Twitter.startsWith('http') ? t.Twitter : `https://twitter.com/${t.Twitter}`
                        await db.insert(socialMediaLinks).values({ teamId: team.id, platform: 'TWITTER', link }).onConflictDoNothing()
                    }
                    if (t.Website) {
                        await db.insert(socialMediaLinks).values({ teamId: team.id, platform: 'WEBSITE', link: t.Website }).onConflictDoNothing()
                    }

                    const targetLeagueId = leagueIdMap.get(t.Region)
                    if (targetLeagueId) {
                        await db.insert(teamLeagues).values({ teamId: team.id, leagueId: targetLeagueId }).onConflictDoNothing()
                    }
                }
            } catch (err: any) {
                console.error(`[Sync] Team insert error for "${t.Name}":`, err.message?.substring(0, 100))
            }
        }
        console.log(`[Sync] ${teamRows.length} teams synced`)

        const allTeams = await db.select({ id: teams.id, slug: teams.slug }).from(teams)
        const teamMap = new Map(allTeams.map(t => [t.slug, t.id]))

        // 3. PLAYERS
        const playerRows = await cargoQueryAll(
            'Players',
            'Players._pageID=id,Players._pageName=pageName,Players.Player,Players.Name,Players.Team,Players.Role,Players.Country,Players.Birthdate,Players.Image,Players.Twitter',
            'Players.IsRetired="No" AND Players.Team IS NOT NULL',
        )

        const playerImageFiles = playerRows.map(p => p.Image).filter(Boolean)
        const playerImageMap = await resolveImageUrls(playerImageFiles)

        let processed = 0
        for (const p of playerRows) {
            try {
                const teamId = teamMap.get(slugify(p.Team)) || null
                const photo = playerImageMap.get(p.Image) || null

                const playerSlug = slugify(p.pageName || p.Player)
                const [player] = await db.insert(players).values({
                    rosterName: p.Player, realName: p.Name || null,
                    slug: playerSlug,
                    role: p.Role?.toUpperCase() || null, photo,
                    teamId,
                    birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                }).onConflictDoUpdate({
                    target: players.slug,
                    set: {
                        rosterName: p.Player, realName: p.Name || null,
                        role: p.Role?.toUpperCase() || null, photo, teamId,
                        birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                        updatedAt: new Date(),
                    },
                }).returning({ id: players.id })

                if (player) {
                    if (p.Country) {
                        const countries = p.Country.split(',').map((c: string) => c.trim())
                        for (const c of countries) {
                            const code = getCountryCode(c)
                            if (code) {
                                await db.insert(playerNationalities).values({ playerId: player.id, countryCode: code }).onConflictDoNothing()
                            }
                        }
                    }

                    if (p.Twitter && p.Twitter !== '') {
                        const link = p.Twitter.startsWith('http') ? p.Twitter : `https://twitter.com/${p.Twitter}`
                        await db.insert(socialMediaLinks).values({ playerId: player.id, platform: 'TWITTER', link }).onConflictDoNothing()
                    }
                }
                processed++
            } catch (err: any) {
                console.error(`[Sync] Player insert error for "${p.Player}":`, err.message?.substring(0, 100))
            }
        }
        console.log(`[Sync] ${processed} players synced`)
        console.log('[Sync] ESPORTS SYNC COMPLETED')
    },
    { connection: redis, concurrency: 1 },
)
