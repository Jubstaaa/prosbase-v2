export interface TrackedLeague {
    id: string
    name: string

    prosbaseSlugs: string[]
    slug: string
}

export const TRACKED_LEAGUES: TrackedLeague[] = [
    {
        id: '98767975604431411',
        name: 'Worlds',
        prosbaseSlugs: ['wcs'],
        slug: 'worlds',
    },
    {
        id: '98767991325878492',
        name: 'MSI',
        prosbaseSlugs: ['msi'],
        slug: 'msi',
    },
    {
        id: '113464388705111224',
        name: 'First Stand',
        prosbaseSlugs: ['fst'],
        slug: 'first_stand',
    },
    {
        id: '117126995932274206',
        name: 'DCGI',
        prosbaseSlugs: ['dcgi', 'dc'],
        slug: 'demacia_cup',
    },
    {
        id: '116096325848746167',
        name: 'Americas Cup',
        prosbaseSlugs: ['ac'],
        slug: 'americas_cup',
    },
    {
        id: '117228885404001005',
        name: 'Asian Games',
        prosbaseSlugs: [],
        slug: 'asian_games',
    },
    { id: '117126993152114070', name: 'WSCI', prosbaseSlugs: [], slug: 'wsci' },
    {
        id: '98767991343597634',
        name: 'TCL',
        prosbaseSlugs: ['tcl'],
        slug: 'turkiye-sampiyonluk-ligi',
    },
    {
        id: '98767991310872058',
        name: 'LCK',
        prosbaseSlugs: ['lck'],
        slug: 'lck',
    },
    {
        id: '98767991314006698',
        name: 'LPL',
        prosbaseSlugs: ['lpl'],
        slug: 'lpl',
    },
    {
        id: '98767991302996019',
        name: 'LEC',
        prosbaseSlugs: ['lec'],
        slug: 'lec',
    },
    {
        id: '98767991299243165',
        name: 'LCS',
        prosbaseSlugs: ['lcs', 'lta-n'],
        slug: 'lcs',
    },
    {
        id: '113476371197627891',
        name: 'LCP',
        prosbaseSlugs: ['lcp'],
        slug: 'lcp',
    },
    {
        id: '98767991332355509',
        name: 'CBLOL',
        prosbaseSlugs: ['cblol', 'lta-s'],
        slug: 'cblol-brazil',
    },
    {
        id: '107213827295848783',
        name: 'VCS',
        prosbaseSlugs: ['vcs'],
        slug: 'vcs',
    },
    {
        id: '100695891328981122',
        name: 'EMEA Masters',
        prosbaseSlugs: ['em'],
        slug: 'emea_masters',
    },
    {
        id: '117370069134032321',
        name: 'LCS Promotion',
        prosbaseSlugs: [],
        slug: 'lcs_promotion',
    },
    {
        id: '117370077081924460',
        name: 'CBLOL Promotion',
        prosbaseSlugs: [],
        slug: 'cblol_promotion',
    },
    {
        id: '117393366911740182',
        name: 'LCP P&R',
        prosbaseSlugs: [],
        slug: 'lcp_promotion',
    },
    {
        id: '109511549831443335',
        name: 'NACL',
        prosbaseSlugs: ['nacl'],
        slug: 'nacl',
    },
]

export const TRACKED_LEAGUE_IDS = TRACKED_LEAGUES.map(league => league.id)

const BY_SLUG = new Map(TRACKED_LEAGUES.map(league => [league.slug, league]))

export function leagueRank(slug: string): number {
    const index = TRACKED_LEAGUES.findIndex(league => league.slug === slug)
    return index === -1 ? TRACKED_LEAGUES.length : index
}

export function trackedLeague(slug: string): null | TrackedLeague {
    return BY_SLUG.get(slug) ?? null
}
