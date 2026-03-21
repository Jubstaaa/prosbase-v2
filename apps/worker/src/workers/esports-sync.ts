import { Worker } from 'bullmq'
import { db, teams, players, socialMediaLinks, leagues, teamLeagues, playerNationalities } from '@prosbase/db'
import { eq, sql } from 'drizzle-orm'
import { redis } from '../redis.ts'

const WIKI_API = 'https://lol.fandom.com/api.php'
const USER_AGENT = 'Prosbase/2.0 (https://prosbase.com; contact@prosbase.com) SyncWorker/1.0'
const FANDOM_FILE_PATH = 'https://lol.fandom.com/wiki/Special:FilePath/'
const DELAY_MS = 3000 // A solid delay to avoid quick 429s

const REGION_MAP: Record<string, string> = {
    'Korea': 'KR', 'South Korea': 'KR', 'China': 'CN', 'Europe': 'EUW', 
    'North America': 'NA', 'Brazil': 'BR', 'Turkey': 'TR', 'Vietnam': 'VN', 
    'Japan': 'JP', 'Oceania': 'OCE', 'Latin America': 'LATAM', 'CIS': 'CIS'
}

function getRegionCode(lpRegion: string | null): string | null {
    if (!lpRegion) return null
    return REGION_MAP[lpRegion] || lpRegion.substring(0, 3).toUpperCase()
}

function sleep(ms: number) { return new Promise((resolve) => setTimeout(resolve, ms)) }

function getFandomImageUrl(filename: string | null): string | null {
    if (!filename || filename === '' || filename === 'None') return null
    return `${FANDOM_FILE_PATH}${filename.trim().replace(/\s/g, '_')}?width=300`
}

function slugify(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

const COUNTRY_MAP: Record<string, string> = {
    'South Korea': 'KR', 'Korea': 'KR', 'China': 'CN', 'Europe': 'EUW', 
    'United States': 'US', 'Canada': 'CA', 'Brazil': 'BR', 'Turkey': 'TR', 
    'Vietnam': 'VN', 'Japan': 'JP', 'Australia': 'AU', 'Taiwan': 'TW', 
    'Hong Kong': 'HK', 'Denmark': 'DK', 'Sweden': 'SE', 'Poland': 'PL', 
    'Germany': 'DE', 'France': 'FR', 'Spain': 'ES', 'United Kingdom': 'GB', 'Russia': 'RU'
}

function getCountryCode(country: string | null): string | null {
    if (!country) return null
    return COUNTRY_MAP[country] || country.substring(0, 2).toUpperCase()
}

async function cargoQueryAll(tables: string, fields: string, where?: string): Promise<any[]> {
    const results: any[] = []
    let offset = 0
    const limit = 500 // MAX LIMIT FOR CARGO API

    console.log(`🚀 [Cargo] Fetching EVERYTHING for ${tables}...`)

    while (true) {
        const params = new URLSearchParams({
            action: 'cargoquery', tables, fields, limit: String(limit), offset: String(offset), format: 'json', origin: '*'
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
                console.log(`[Cargo] Fetched batch of ${batch.length} rows (Total: ${results.length})`)
                
                if (batch.length < limit) {
                    return results // We got everything
                }
                break // break retry loop and continue to next offset
            } catch (err: any) {
                console.error(`[Cargo] Fetch error: ${err.message}`)
                await sleep(5000)
            }
        }
        
        if (!success) {
            console.error(`[Cargo] Failed to fetch after 5 attempts. Stopping pagination for ${tables}.`)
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
        console.log('🚀 [Sync] STARTING FULL DB SYNC (MAX LIMIT: 500)')
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

        // 1. LEAGUES
        const leagueRows = await cargoQueryAll('Leagues', '_pageID=id,League=name,League_Short=short,Region=region,_pageName=slug')
        const leagueIdMap = new Map<string, number>()
        for (const l of leagueRows) {
            try {
                const [league] = await db.insert(leagues).values({
                    id: Number(l.id), name: l.name, shortName: l.short || null, slug: slugify(l.slug || l.name), logo: null
                }).onConflictDoUpdate({
                    target: leagues.name,
                    set: { updatedAt: new Date() }
                }).returning({ id: leagues.id })

                if (league) leagueIdMap.set(l.name, league.id)
            } catch {}
        }

        // 2. TEAMS
        const teamRows = await cargoQueryAll('Teams', 'Teams._pageID=id,Teams.OverviewPage,Teams.Name,Teams.Short,Teams.Image,Teams.Region,Teams.Twitter,Teams.Website', 'Teams.IsDisbanded="No"')
        for (const t of teamRows) {
            try {
                const [team] = await db.insert(teams).values({
                    id: Number(t.id), name: t.Name, shortName: t.Short || null,
                    slug: slugify(t.OverviewPage || t.Name),
                    logo: getFandomImageUrl(t.Image), regionCode: getRegionCode(t.Region)
                }).onConflictDoUpdate({
                    target: teams.id,
                    set: { logo: getFandomImageUrl(t.Image), regionCode: getRegionCode(t.Region), updatedAt: new Date() }
                }).returning({ id: teams.id })

                if (team) {
                    if (t.Twitter) await db.insert(socialMediaLinks).values({ teamId: team.id, platform: 'TWITTER', link: t.Twitter.startsWith('http') ? t.Twitter : `https://twitter.com/${t.Twitter}` }).onConflictDoNothing()
                    if (t.Website) await db.insert(socialMediaLinks).values({ teamId: team.id, platform: 'WEBSITE', link: t.Website }).onConflictDoNothing()
                    
                    const targetLeagueId = leagueIdMap.get(t.Region)
                    if (targetLeagueId) {
                        await db.insert(teamLeagues).values({ teamId: team.id, leagueId: targetLeagueId }).onConflictDoNothing()
                    }
                }
            } catch {}
        }
        
        const allTeams = await db.select({ id: teams.id, slug: teams.slug }).from(teams)
        const teamMap = new Map(allTeams.map(t => [t.slug, t.id]))

        // 3. PLAYERS (THE ULTIMATE FETCH)
        const playerRows = await cargoQueryAll(
            'Players', 
            'Players._pageID=id,Players._pageName=pageName,Players.Player,Players.Name,Players.Team,Players.Role,Players.Country,Players.Birthdate,Players.Image,Players.Twitter', 
            'Players.IsRetired="No" AND Players.Team IS NOT NULL'
        )

        let processed = 0
        for (const p of playerRows) {
            try {
                const teamId = teamMap.get(slugify(p.Team)) || null

                const [player] = await db.insert(players).values({
                    id: Number(p.id), rosterName: p.Player, realName: p.Name || null,
                    slug: slugify(p.pageName || p.Player),
                    role: p.Role?.toUpperCase() || null, photo: getFandomImageUrl(p.Image),
                    teamId: teamId,
                    birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                }).onConflictDoUpdate({
                    target: players.id,
                    set: {
                        photo: getFandomImageUrl(p.Image), teamId: teamId,
                        birthdate: p.Birthdate && p.Birthdate !== '' ? p.Birthdate : null,
                        updatedAt: new Date()
                    }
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
                    
                    const socials = [
                        { platform: 'TWITTER', link: p.Twitter },
                    ].filter(s => s.link && s.link !== '')

                    for (const s of socials) {
                        const fullLink = s.link.startsWith('http') ? s.link : `https://${s.platform.toLowerCase()}.com/${s.link}`
                        await db.insert(socialMediaLinks).values({
                            playerId: player.id, platform: s.platform, link: fullLink
                        }).onConflictDoNothing()
                    }
                }
                processed++
            } catch {}
        }
        console.log(`✅ [Sync] Successfully processed ALL ${processed} active players!`)
        console.log('🏁 [Sync] FULL DATA SYNC COMPLETED!')
    },
    { connection: redis, concurrency: 1 },
)
