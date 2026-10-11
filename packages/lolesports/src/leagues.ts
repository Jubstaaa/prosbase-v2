export interface TrackedLeague {
    id: string
    slug: string
    name: string
    // prosbase `leagues.slug` values the league maps onto; several when Leaguepedia splits
    // one lolesports league across eras (LCS → LTA North).
    prosbaseSlugs: string[]
}

// Ordered by how prominently each league is shown.
export const TRACKED_LEAGUES: TrackedLeague[] = [
    { id: '98767975604431411', slug: 'worlds', name: 'Worlds', prosbaseSlugs: ['wcs'] },
    { id: '98767991325878492', slug: 'msi', name: 'MSI', prosbaseSlugs: ['msi'] },
    { id: '113464388705111224', slug: 'first_stand', name: 'First Stand', prosbaseSlugs: ['fst'] },
    { id: '98767991343597634', slug: 'turkiye-sampiyonluk-ligi', name: 'TCL', prosbaseSlugs: ['tcl'] },
    { id: '98767991310872058', slug: 'lck', name: 'LCK', prosbaseSlugs: ['lck'] },
    { id: '98767991314006698', slug: 'lpl', name: 'LPL', prosbaseSlugs: ['lpl'] },
    { id: '98767991302996019', slug: 'lec', name: 'LEC', prosbaseSlugs: ['lec'] },
    { id: '98767991299243165', slug: 'lcs', name: 'LCS', prosbaseSlugs: ['lcs', 'lta-n'] },
    { id: '113476371197627891', slug: 'lcp', name: 'LCP', prosbaseSlugs: ['lcp'] },
    { id: '98767991332355509', slug: 'cblol-brazil', name: 'CBLOL', prosbaseSlugs: ['cblol', 'lta-s'] },
    { id: '107213827295848783', slug: 'vcs', name: 'VCS', prosbaseSlugs: ['vcs'] },
    { id: '100695891328981122', slug: 'emea_masters', name: 'EMEA Masters', prosbaseSlugs: ['em'] },
]

export const TRACKED_LEAGUE_IDS = TRACKED_LEAGUES.map((league) => league.id)

const BY_SLUG = new Map(TRACKED_LEAGUES.map((league) => [league.slug, league]))

export function trackedLeague(slug: string) {
    return BY_SLUG.get(slug) ?? null
}

export function leagueRank(slug: string) {
    const index = TRACKED_LEAGUES.findIndex((league) => league.slug === slug)
    return index === -1 ? TRACKED_LEAGUES.length : index
}
