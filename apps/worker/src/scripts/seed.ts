import { db, summonerRegions, teamRegions, countries, ranks, seasons, splits } from '@prosbase/db'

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

const COUNTRIES_DATA = [
    { code: 'AF', name: 'Afghanistan', fullName: 'Islamic Republic of Afghanistan', continentCode: 'AS' },
    { code: 'AL', name: 'Albania', fullName: 'Republic of Albania', continentCode: 'EU' },
    { code: 'DZ', name: 'Algeria', fullName: "People's Democratic Republic of Algeria", continentCode: 'AF' },
    { code: 'AD', name: 'Andorra', fullName: 'Principality of Andorra', continentCode: 'EU' },
    { code: 'AO', name: 'Angola', fullName: 'Republic of Angola', continentCode: 'AF' },
    { code: 'AG', name: 'Antigua and Barbuda', fullName: 'Antigua and Barbuda', continentCode: 'NA' },
    { code: 'AR', name: 'Argentina', fullName: 'Argentine Republic', continentCode: 'SA' },
    { code: 'AM', name: 'Armenia', fullName: 'Republic of Armenia', continentCode: 'AS' },
    { code: 'AU', name: 'Australia', fullName: 'Commonwealth of Australia', continentCode: 'OC' },
    { code: 'AT', name: 'Austria', fullName: 'Republic of Austria', continentCode: 'EU' },
    { code: 'AZ', name: 'Azerbaijan', fullName: 'Republic of Azerbaijan', continentCode: 'AS' },
    { code: 'BS', name: 'Bahamas', fullName: 'Commonwealth of the Bahamas', continentCode: 'NA' },
    { code: 'BH', name: 'Bahrain', fullName: 'Kingdom of Bahrain', continentCode: 'AS' },
    { code: 'BD', name: 'Bangladesh', fullName: "People's Republic of Bangladesh", continentCode: 'AS' },
    { code: 'BB', name: 'Barbados', fullName: 'Barbados', continentCode: 'NA' },
    { code: 'BY', name: 'Belarus', fullName: 'Republic of Belarus', continentCode: 'EU' },
    { code: 'BE', name: 'Belgium', fullName: 'Kingdom of Belgium', continentCode: 'EU' },
    { code: 'BZ', name: 'Belize', fullName: 'Belize', continentCode: 'NA' },
    { code: 'BJ', name: 'Benin', fullName: 'Republic of Benin', continentCode: 'AF' },
    { code: 'BT', name: 'Bhutan', fullName: 'Kingdom of Bhutan', continentCode: 'AS' },
    { code: 'BO', name: 'Bolivia', fullName: 'Plurinational State of Bolivia', continentCode: 'SA' },
    { code: 'BA', name: 'Bosnia and Herzegovina', fullName: 'Bosnia and Herzegovina', continentCode: 'EU' },
    { code: 'BW', name: 'Botswana', fullName: 'Republic of Botswana', continentCode: 'AF' },
    { code: 'BR', name: 'Brazil', fullName: 'Federative Republic of Brazil', continentCode: 'SA' },
    { code: 'BN', name: 'Brunei', fullName: 'Nation of Brunei', continentCode: 'AS' },
    { code: 'BG', name: 'Bulgaria', fullName: 'Republic of Bulgaria', continentCode: 'EU' },
    { code: 'BF', name: 'Burkina Faso', fullName: 'Burkina Faso', continentCode: 'AF' },
    { code: 'KH', name: 'Cambodia', fullName: 'Kingdom of Cambodia', continentCode: 'AS' },
    { code: 'CM', name: 'Cameroon', fullName: 'Republic of Cameroon', continentCode: 'AF' },
    { code: 'CA', name: 'Canada', fullName: 'Canada', continentCode: 'NA' },
    { code: 'CL', name: 'Chile', fullName: 'Republic of Chile', continentCode: 'SA' },
    { code: 'CN', name: 'China', fullName: "People's Republic of China", continentCode: 'AS' },
    { code: 'CO', name: 'Colombia', fullName: 'Republic of Colombia', continentCode: 'SA' },
    { code: 'CR', name: 'Costa Rica', fullName: 'Republic of Costa Rica', continentCode: 'NA' },
    { code: 'HR', name: 'Croatia', fullName: 'Republic of Croatia', continentCode: 'EU' },
    { code: 'CU', name: 'Cuba', fullName: 'Republic of Cuba', continentCode: 'NA' },
    { code: 'CY', name: 'Cyprus', fullName: 'Republic of Cyprus', continentCode: 'EU' },
    { code: 'CZ', name: 'Czech Republic', fullName: 'Czech Republic', continentCode: 'EU' },
    { code: 'CD', name: 'DR Congo', fullName: 'Democratic Republic of the Congo', continentCode: 'AF' },
    { code: 'DK', name: 'Denmark', fullName: 'Kingdom of Denmark', continentCode: 'EU' },
    { code: 'DO', name: 'Dominican Republic', fullName: 'Dominican Republic', continentCode: 'NA' },
    { code: 'EC', name: 'Ecuador', fullName: 'Republic of Ecuador', continentCode: 'SA' },
    { code: 'EG', name: 'Egypt', fullName: 'Arab Republic of Egypt', continentCode: 'AF' },
    { code: 'SV', name: 'El Salvador', fullName: 'Republic of El Salvador', continentCode: 'NA' },
    { code: 'EE', name: 'Estonia', fullName: 'Republic of Estonia', continentCode: 'EU' },
    { code: 'ET', name: 'Ethiopia', fullName: 'Federal Democratic Republic of Ethiopia', continentCode: 'AF' },
    { code: 'FI', name: 'Finland', fullName: 'Republic of Finland', continentCode: 'EU' },
    { code: 'FR', name: 'France', fullName: 'French Republic', continentCode: 'EU' },
    { code: 'GE', name: 'Georgia', fullName: 'Georgia', continentCode: 'AS' },
    { code: 'DE', name: 'Germany', fullName: 'Federal Republic of Germany', continentCode: 'EU' },
    { code: 'GH', name: 'Ghana', fullName: 'Republic of Ghana', continentCode: 'AF' },
    { code: 'GR', name: 'Greece', fullName: 'Hellenic Republic', continentCode: 'EU' },
    { code: 'GT', name: 'Guatemala', fullName: 'Republic of Guatemala', continentCode: 'NA' },
    { code: 'HN', name: 'Honduras', fullName: 'Republic of Honduras', continentCode: 'NA' },
    { code: 'HK', name: 'Hong Kong', fullName: 'Hong Kong SAR', continentCode: 'AS' },
    { code: 'HU', name: 'Hungary', fullName: 'Hungary', continentCode: 'EU' },
    { code: 'IS', name: 'Iceland', fullName: 'Republic of Iceland', continentCode: 'EU' },
    { code: 'IN', name: 'India', fullName: 'Republic of India', continentCode: 'AS' },
    { code: 'ID', name: 'Indonesia', fullName: 'Republic of Indonesia', continentCode: 'AS' },
    { code: 'IR', name: 'Iran', fullName: 'Islamic Republic of Iran', continentCode: 'AS' },
    { code: 'IQ', name: 'Iraq', fullName: 'Republic of Iraq', continentCode: 'AS' },
    { code: 'IE', name: 'Ireland', fullName: 'Ireland', continentCode: 'EU' },
    { code: 'IL', name: 'Israel', fullName: 'State of Israel', continentCode: 'AS' },
    { code: 'IT', name: 'Italy', fullName: 'Italian Republic', continentCode: 'EU' },
    { code: 'JM', name: 'Jamaica', fullName: 'Jamaica', continentCode: 'NA' },
    { code: 'JP', name: 'Japan', fullName: 'Japan', continentCode: 'AS' },
    { code: 'JO', name: 'Jordan', fullName: 'Hashemite Kingdom of Jordan', continentCode: 'AS' },
    { code: 'KZ', name: 'Kazakhstan', fullName: 'Republic of Kazakhstan', continentCode: 'AS' },
    { code: 'KE', name: 'Kenya', fullName: 'Republic of Kenya', continentCode: 'AF' },
    { code: 'KW', name: 'Kuwait', fullName: 'State of Kuwait', continentCode: 'AS' },
    { code: 'KG', name: 'Kyrgyzstan', fullName: 'Kyrgyz Republic', continentCode: 'AS' },
    { code: 'LA', name: 'Laos', fullName: "Lao People's Democratic Republic", continentCode: 'AS' },
    { code: 'LV', name: 'Latvia', fullName: 'Republic of Latvia', continentCode: 'EU' },
    { code: 'LB', name: 'Lebanon', fullName: 'Lebanese Republic', continentCode: 'AS' },
    { code: 'LT', name: 'Lithuania', fullName: 'Republic of Lithuania', continentCode: 'EU' },
    { code: 'LU', name: 'Luxembourg', fullName: 'Grand Duchy of Luxembourg', continentCode: 'EU' },
    { code: 'MO', name: 'Macau', fullName: 'Macau SAR', continentCode: 'AS' },
    { code: 'MY', name: 'Malaysia', fullName: 'Malaysia', continentCode: 'AS' },
    { code: 'MV', name: 'Maldives', fullName: 'Republic of Maldives', continentCode: 'AS' },
    { code: 'MT', name: 'Malta', fullName: 'Republic of Malta', continentCode: 'EU' },
    { code: 'MX', name: 'Mexico', fullName: 'United Mexican States', continentCode: 'NA' },
    { code: 'MD', name: 'Moldova', fullName: 'Republic of Moldova', continentCode: 'EU' },
    { code: 'MC', name: 'Monaco', fullName: 'Principality of Monaco', continentCode: 'EU' },
    { code: 'MN', name: 'Mongolia', fullName: 'Mongolia', continentCode: 'AS' },
    { code: 'ME', name: 'Montenegro', fullName: 'Montenegro', continentCode: 'EU' },
    { code: 'MA', name: 'Morocco', fullName: 'Kingdom of Morocco', continentCode: 'AF' },
    { code: 'MM', name: 'Myanmar', fullName: 'Republic of the Union of Myanmar', continentCode: 'AS' },
    { code: 'NP', name: 'Nepal', fullName: 'Federal Democratic Republic of Nepal', continentCode: 'AS' },
    { code: 'NL', name: 'Netherlands', fullName: 'Kingdom of the Netherlands', continentCode: 'EU' },
    { code: 'NZ', name: 'New Zealand', fullName: 'New Zealand', continentCode: 'OC' },
    { code: 'NI', name: 'Nicaragua', fullName: 'Republic of Nicaragua', continentCode: 'NA' },
    { code: 'NG', name: 'Nigeria', fullName: 'Federal Republic of Nigeria', continentCode: 'AF' },
    { code: 'MK', name: 'North Macedonia', fullName: 'Republic of North Macedonia', continentCode: 'EU' },
    { code: 'NO', name: 'Norway', fullName: 'Kingdom of Norway', continentCode: 'EU' },
    { code: 'OM', name: 'Oman', fullName: 'Sultanate of Oman', continentCode: 'AS' },
    { code: 'PK', name: 'Pakistan', fullName: 'Islamic Republic of Pakistan', continentCode: 'AS' },
    { code: 'PA', name: 'Panama', fullName: 'Republic of Panama', continentCode: 'NA' },
    { code: 'PY', name: 'Paraguay', fullName: 'Republic of Paraguay', continentCode: 'SA' },
    { code: 'PE', name: 'Peru', fullName: 'Republic of Peru', continentCode: 'SA' },
    { code: 'PH', name: 'Philippines', fullName: 'Republic of the Philippines', continentCode: 'AS' },
    { code: 'PL', name: 'Poland', fullName: 'Republic of Poland', continentCode: 'EU' },
    { code: 'PT', name: 'Portugal', fullName: 'Portuguese Republic', continentCode: 'EU' },
    { code: 'QA', name: 'Qatar', fullName: 'State of Qatar', continentCode: 'AS' },
    { code: 'RO', name: 'Romania', fullName: 'Romania', continentCode: 'EU' },
    { code: 'RU', name: 'Russia', fullName: 'Russian Federation', continentCode: 'EU' },
    { code: 'SA', name: 'Saudi Arabia', fullName: 'Kingdom of Saudi Arabia', continentCode: 'AS' },
    { code: 'SN', name: 'Senegal', fullName: 'Republic of Senegal', continentCode: 'AF' },
    { code: 'RS', name: 'Serbia', fullName: 'Republic of Serbia', continentCode: 'EU' },
    { code: 'SG', name: 'Singapore', fullName: 'Republic of Singapore', continentCode: 'AS' },
    { code: 'SK', name: 'Slovakia', fullName: 'Slovak Republic', continentCode: 'EU' },
    { code: 'SI', name: 'Slovenia', fullName: 'Republic of Slovenia', continentCode: 'EU' },
    { code: 'ZA', name: 'South Africa', fullName: 'Republic of South Africa', continentCode: 'AF' },
    { code: 'KR', name: 'South Korea', fullName: 'Republic of Korea', continentCode: 'AS' },
    { code: 'ES', name: 'Spain', fullName: 'Kingdom of Spain', continentCode: 'EU' },
    { code: 'LK', name: 'Sri Lanka', fullName: 'Democratic Socialist Republic of Sri Lanka', continentCode: 'AS' },
    { code: 'SE', name: 'Sweden', fullName: 'Kingdom of Sweden', continentCode: 'EU' },
    { code: 'CH', name: 'Switzerland', fullName: 'Swiss Confederation', continentCode: 'EU' },
    { code: 'SY', name: 'Syria', fullName: 'Syrian Arab Republic', continentCode: 'AS' },
    { code: 'TW', name: 'Taiwan', fullName: 'Taiwan', continentCode: 'AS' },
    { code: 'TH', name: 'Thailand', fullName: 'Kingdom of Thailand', continentCode: 'AS' },
    { code: 'TN', name: 'Tunisia', fullName: 'Tunisian Republic', continentCode: 'AF' },
    { code: 'TR', name: 'Turkey', fullName: 'Republic of Turkey', continentCode: 'AS' },
    { code: 'UA', name: 'Ukraine', fullName: 'Ukraine', continentCode: 'EU' },
    { code: 'AE', name: 'United Arab Emirates', fullName: 'United Arab Emirates', continentCode: 'AS' },
    { code: 'GB', name: 'United Kingdom', fullName: 'United Kingdom of Great Britain and Northern Ireland', continentCode: 'EU' },
    { code: 'US', name: 'United States', fullName: 'United States of America', continentCode: 'NA' },
    { code: 'UY', name: 'Uruguay', fullName: 'Eastern Republic of Uruguay', continentCode: 'SA' },
    { code: 'UZ', name: 'Uzbekistan', fullName: 'Republic of Uzbekistan', continentCode: 'AS' },
    { code: 'VE', name: 'Venezuela', fullName: 'Bolivarian Republic of Venezuela', continentCode: 'SA' },
    { code: 'VN', name: 'Vietnam', fullName: 'Socialist Republic of Vietnam', continentCode: 'AS' },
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

    for (const country of COUNTRIES_DATA) {
        await db.insert(countries).values(country).onConflictDoNothing()
    }
    console.log(`[Seed] ${COUNTRIES_DATA.length} countries`)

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
