import { db, summonerRegions, teamRegions, ranks, seasons, splits } from '@prosbase/db'

const SUMMONER_REGIONS = [
    { order: 1, name: 'Europe West', region: 'euw1', code: 'EUW' },
    { order: 2, name: 'Korea', region: 'kr', code: 'KR' },
    { order: 3, name: 'North America', region: 'na1', code: 'NA' },
    { order: 4, name: 'Europe Nordic & East', region: 'eun1', code: 'EUNE' },
    { order: 5, name: 'Brazil', region: 'br1', code: 'BR' },
    { order: 6, name: 'Latin America North', region: 'la1', code: 'LAN' },
    { order: 7, name: 'Latin America South', region: 'la2', code: 'LAS' },
    { order: 8, name: 'Oceania', region: 'oc1', code: 'OCE' },
    { order: 9, name: 'Turkey', region: 'tr1', code: 'TR' },
    { order: 10, name: 'Russia', region: 'ru', code: 'RU' },
    { order: 11, name: 'Japan', region: 'jp1', code: 'JP' },
    { order: 12, name: 'Philippines', region: 'ph2', code: 'PH' },
    { order: 13, name: 'Singapore', region: 'sg2', code: 'SG' },
    { order: 14, name: 'Thailand', region: 'th2', code: 'TH' },
    { order: 15, name: 'Taiwan', region: 'tw2', code: 'TW' },
    { order: 16, name: 'Vietnam', region: 'vn2', code: 'VN' },
    { order: 17, name: 'Middle East', region: 'me1', code: 'ME' },
]

const TEAM_REGIONS = [
    { name: 'Europe', code: 'EU' },
    { name: 'Korea', code: 'KR' },
    { name: 'North America', code: 'NA' },
    { name: 'China', code: 'CN' },
    { name: 'Latin America', code: 'LATAM' },
    { name: 'Brazil', code: 'BR' },
    { name: 'Oceania', code: 'OCE' },
    { name: 'Turkey', code: 'TR' },
    { name: 'Japan', code: 'JP' },
    { name: 'Southeast Asia', code: 'SEA' },
    { name: 'Taiwan/Hong Kong/Macau', code: 'PCS' },
    { name: 'Vietnam', code: 'VN' },
    { name: 'CIS', code: 'CIS' },
    { name: 'Middle East & North Africa', code: 'MENA' },
]

const RANK_TIERS = [
    'IRON IV', 'IRON III', 'IRON II', 'IRON I',
    'BRONZE IV', 'BRONZE III', 'BRONZE II', 'BRONZE I',
    'SILVER IV', 'SILVER III', 'SILVER II', 'SILVER I',
    'GOLD IV', 'GOLD III', 'GOLD II', 'GOLD I',
    'PLATINUM IV', 'PLATINUM III', 'PLATINUM II', 'PLATINUM I',
    'EMERALD IV', 'EMERALD III', 'EMERALD II', 'EMERALD I',
    'DIAMOND IV', 'DIAMOND III', 'DIAMOND II', 'DIAMOND I',
    'MASTER I', 'GRANDMASTER I', 'CHALLENGER I',
]

async function seed() {
    console.log('[Seed] Starting...')

    for (const region of SUMMONER_REGIONS) {
        await db.insert(summonerRegions).values(region).onConflictDoNothing()
    }
    console.log(`[Seed] ${SUMMONER_REGIONS.length} summoner regions`)

    for (const region of TEAM_REGIONS) {
        await db.insert(teamRegions).values(region).onConflictDoNothing()
    }
    console.log(`[Seed] ${TEAM_REGIONS.length} team regions`)

    for (let i = 0; i < RANK_TIERS.length; i++) {
        const rank = RANK_TIERS[i]!
        await db.insert(ranks).values({
            id: rank,
            name: rank,
            order: i + 1,
        }).onConflictDoNothing()
    }
    console.log(`[Seed] ${RANK_TIERS.length} ranks`)

    await db.insert(seasons).values({ id: 1, name: 'Season 2025', order: 1 }).onConflictDoNothing()
    await db.insert(splits).values([
        { id: 1, name: 'Split 1', order: 1, seasonId: 1, currentSplit: false },
        { id: 2, name: 'Split 2', order: 2, seasonId: 1, currentSplit: true },
    ]).onConflictDoNothing()
    console.log('[Seed] Seasons & splits')

    console.log('[Seed] Done!')
    process.exit(0)
}

seed().catch((err) => {
    console.error('[Seed] Error:', err)
    process.exit(1)
})
