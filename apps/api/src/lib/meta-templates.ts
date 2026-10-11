import type { JsonLdNode, RouteMeta } from '@prosbase/types'

const BRAND = 'Prosbase'
const LEGAL_ENTITY = 'TOGSEL-FZCO'

export const OG_TYPES = [
    'default', 'probuilds', 'player', 'champion', 'team', 'league', 'pros', 'streams', 'live',
] as const

export function ogImageUrl(siteUrl: string, type: string): string {
    return `${trimSlash(siteUrl)}/og/${type}.png`
}

export function canonicalUrl(siteUrl: string, path: string): string {
    return `${trimSlash(siteUrl)}${path}`
}

function trimSlash(value: string): string {
    return value.replace(/\/+$/, '')
}

function organizationNode(siteUrl: string): JsonLdNode {
    return {
        '@type': 'Organization',
        '@id': `${trimSlash(siteUrl)}/#organization`,
        name: BRAND,
        legalName: LEGAL_ENTITY,
        url: `${trimSlash(siteUrl)}/`,
        logo: `${trimSlash(siteUrl)}/logo.svg`,
        email: 'contact@prosbase.com',
        sameAs: [
            'https://x.com/prosbase',
            'https://instagram.com/prosbase_',
            'https://discord.gg/XUtyAqXe',
        ],
    }
}

function websiteNode(siteUrl: string): JsonLdNode {
    return {
        '@type': 'WebSite',
        '@id': `${trimSlash(siteUrl)}/#website`,
        name: BRAND,
        url: `${trimSlash(siteUrl)}/`,
        publisher: { '@id': `${trimSlash(siteUrl)}/#organization` },
        potentialAction: {
            '@type': 'SearchAction',
            target: {
                '@type': 'EntryPoint',
                urlTemplate: `${trimSlash(siteUrl)}/search?q={search_term_string}`,
            },
            'query-input': 'required name=search_term_string',
        },
    }
}

function breadcrumbNode(siteUrl: string, trail: { name: string; path: string }[]): JsonLdNode {
    return {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: canonicalUrl(siteUrl, item.path),
        })),
    }
}

interface StaticEntry {
    title: string
    description: string
    og: string
    h1: string
    intro: string
    noindex?: boolean
}

const STATIC_ROUTES: Record<string, StaticEntry> = {
    '/': {
        title: `${BRAND} — LoL Pro Player Builds & Stats`,
        description: 'Live pro builds, leaderboards, pentakills and stats for League of Legends pro players.',
        og: 'default',
        // Must match the visible h1 in home-hero.tsx, otherwise the pre-hydration
        // shell and the rendered page disagree.
        h1: 'Track League of Legends pro players, builds and live games',
        intro: 'Prosbase tracks professional League of Legends players in solo queue. Ranked accounts, match history, item builds, runes, teams and streams from professional players across every major region — updated continuously.',
    },
    '/leaderboards': {
        title: `Leaderboards — Top Ranked LoL Pros | ${BRAND}`,
        description: 'Solo queue leaderboards for professional League of Legends players, filterable by region, role, country, league and team.',
        og: 'default',
        h1: 'LoL Pro Player Leaderboards',
        intro: 'Top ranked professional League of Legends players across all regions, with LP, win rate, team and league. Filter by region, role, country, league or team.',
    },
    '/probuilds': {
        title: `Pro Builds — LoL Pro Player Builds | ${BRAND}`,
        description: 'Real-time item builds, runes and skill orders from professional League of Legends players.',
        og: 'probuilds',
        h1: 'LoL Pro Builds',
        intro: 'Item builds, runes, summoner spells and skill orders taken from the most recent solo queue games of professional League of Legends players. Filter by champion, role, region and player.',
    },
    '/pentakills': {
        title: `Pentakills — LoL Pro Pentakill Videos | ${BRAND}`,
        description: 'Watch pentakill highlight videos from professional League of Legends players.',
        og: 'default',
        h1: 'LoL Pro Pentakills',
        intro: 'Pentakill highlight clips from professional League of Legends players, with the champion, patch and match they happened in.',
    },
    '/pros': {
        title: `Pro Players — LoL Pros & Stats | ${BRAND}`,
        description: 'Browse professional League of Legends players, their teams, ranks and builds.',
        og: 'pros',
        h1: 'LoL Pro Players',
        intro: 'Every professional League of Legends player tracked on Prosbase, with their current team, role, region and solo queue rank. Open a player to see their builds, match history and career stats.',
    },
    '/teams': {
        title: `Teams — LoL Pro Teams & Rosters | ${BRAND}`,
        description: 'Explore professional League of Legends teams, rosters and league affiliations.',
        og: 'team',
        h1: 'LoL Pro Teams',
        intro: 'Professional League of Legends teams with their active rosters, regions and league affiliations. Open a team to see each player’s rank and recent pro builds.',
    },
    '/champions': {
        title: `Champions — LoL Pro Builds by Champion | ${BRAND}`,
        description: 'Find pro builds, runes and item paths for every League of Legends champion.',
        og: 'champion',
        h1: 'LoL Pro Builds by Champion',
        intro: 'Pick a champion to see how professional players build it: item paths, runes, summoner spells and skill order from their most recent games.',
    },
    '/leagues': {
        title: `Leagues — LoL Pro Leagues | ${BRAND}`,
        description: 'Professional League of Legends leagues, their teams and players.',
        og: 'league',
        h1: 'LoL Pro Leagues',
        intro: 'Professional League of Legends leagues and regions, with the teams competing in each and the players on their rosters.',
    },
    '/streams': {
        title: `Streams — Live LoL Pro Streams | ${BRAND}`,
        description: 'Watch live streams from professional League of Legends players.',
        og: 'streams',
        h1: 'Live LoL Pro Streams',
        intro: 'Professional League of Legends players who are streaming right now, with viewer counts and the champion they are playing.',
    },
    '/esports': {
        title: `Esports — Live LoL Esports Scores & Schedule | ${BRAND}`,
        description: 'Live scores, schedule and results for Worlds, MSI, LCK, LPL, LEC, LCS, TCL and more League of Legends esports leagues.',
        og: 'live',
        h1: 'LoL Esports',
        intro: 'Live professional League of Legends matches with in-game stats, upcoming series and recent results across the major leagues and international events.',
    },
    '/live': {
        title: `Live Games — LoL Pros In Game Now | ${BRAND}`,
        description: 'See which professional League of Legends players are in a live game right now.',
        og: 'live',
        h1: 'LoL Pros In Game Now',
        intro: 'Professional League of Legends players currently in a solo queue game, with live match details, team compositions and the builds they are running.',
    },
    '/ghosts': {
        title: `Ghost Players — Unassigned LoL Accounts | ${BRAND}`,
        description: 'Solo queue accounts on Prosbase that are not yet matched to a professional player.',
        og: 'default',
        h1: 'Ghost Players',
        intro: 'High-elo accounts tracked on Prosbase that have not yet been matched to a professional player profile.',
    },
    '/search': {
        title: `Search | ${BRAND}`,
        description: 'Search professional League of Legends players, teams and leagues.',
        og: 'default',
        h1: 'Search Prosbase',
        intro: 'Search professional League of Legends players, teams and leagues.',
        noindex: true,
    },
    '/create-profile': {
        title: `Create Profile | ${BRAND}`,
        description: 'Create your Prosbase profile.',
        og: 'default',
        h1: 'Create Your Prosbase Profile',
        intro: 'Link your solo queue account to a Prosbase profile.',
        noindex: true,
    },
    '/about': {
        title: `How Prosbase Works — Data Sources & Methodology | ${BRAND}`,
        description: 'Where Prosbase data comes from, how solo queue accounts are matched to professional players, how often each source refreshes, and how to report incorrect data.',
        og: 'default',
        h1: 'How Prosbase Works',
        intro: 'Where Prosbase data comes from, how professional players are matched to their solo queue accounts, how often each source refreshes, what each statistic measures, and how to report something that looks wrong.',
    },
    '/privacy-policy': {
        title: `Privacy Policy | ${BRAND}`,
        description: `How ${LEGAL_ENTITY} collects, uses and protects your personal information on Prosbase.`,
        og: 'default',
        h1: 'Privacy Policy',
        intro: `How ${LEGAL_ENTITY} collects, uses, discloses, retains and protects your personal information when you use Prosbase.`,
    },
    '/terms-of-service': {
        title: `Terms of Service | ${BRAND}`,
        description: 'The terms that govern your use of Prosbase.',
        og: 'default',
        h1: 'Terms of Service',
        intro: 'The terms and conditions that govern your use of the Prosbase website and services.',
    },
    '/cookies': {
        title: `Cookie Policy | ${BRAND}`,
        description: 'How Prosbase uses cookies and similar technologies, and how to control them.',
        og: 'default',
        h1: 'Cookie Policy',
        intro: 'How Prosbase uses cookies and similar technologies to recognise you, and how you can control them.',
    },
}

const NOINDEX_PREFIXES = ['/dashboard', '/stream-overlay']

export function staticMeta(siteUrl: string, path: string): RouteMeta | null {
    const entry = STATIC_ROUTES[path]
    if (entry) {
        return {
            title: entry.title,
            description: entry.description,
            canonical: canonicalUrl(siteUrl, path),
            ogImage: ogImageUrl(siteUrl, entry.og),
            ogType: 'website',
            noindex: entry.noindex,
            h1: entry.h1,
            intro: entry.intro,
            jsonLd: path === '/'
                ? [organizationNode(siteUrl), websiteNode(siteUrl)]
                : undefined,
        }
    }

    if (NOINDEX_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))) {
        return {
            title: `${BRAND}`,
            description: '',
            canonical: canonicalUrl(siteUrl, path),
            ogImage: ogImageUrl(siteUrl, 'default'),
            ogType: 'website',
            noindex: true,
        }
    }

    return null
}

export function notFoundMeta(siteUrl: string, path: string): RouteMeta {
    return {
        title: `Page Not Found | ${BRAND}`,
        description: 'The page you are looking for does not exist on Prosbase.',
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        noindex: true,
        status: 404,
        h1: 'Page Not Found',
        intro: 'The page you are looking for does not exist. Browse pro players, teams, leagues and champion builds from the links below.',
    }
}

export function unavailableMeta(siteUrl: string, path: string): RouteMeta {
    return {
        title: `${BRAND} — Temporarily Unavailable`,
        description: 'Prosbase data is temporarily unavailable. Please try again shortly.',
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        noindex: true,
        status: 503,
        h1: 'Temporarily Unavailable',
        intro: 'Live data is temporarily unavailable. Please try again in a few moments.',
    }
}

export function redirectMeta(siteUrl: string, target: string): RouteMeta {
    return {
        title: `${BRAND}`,
        description: '',
        canonical: canonicalUrl(siteUrl, target),
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        noindex: true,
        status: 301,
        redirect: target,
    }
}

export function playerMeta(
    siteUrl: string,
    path: string,
    p: { rosterName: string | null; realName: string | null; teamName: string | null; role: string | null },
): RouteMeta {
    const name = p.rosterName || p.realName || 'Player'
    const team = p.teamName ? ` for ${p.teamName}` : ''
    const role = p.role ? ` ${p.role}` : ''
    const roleSentence = p.role
        ? `${name} is a professional League of Legends ${p.role.toLowerCase()} player${team}.`
        : `${name} is a professional League of Legends player${team}.`

    const person: JsonLdNode = {
        '@type': 'Person',
        name,
        url: canonicalUrl(siteUrl, path),
        jobTitle: 'Professional League of Legends Player',
    }
    if (p.realName && p.rosterName && p.realName !== p.rosterName) person.alternateName = p.realName
    if (p.teamName) person.memberOf = { '@type': 'SportsTeam', name: p.teamName }

    return {
        title: `${name} — Pro Builds & Stats | ${BRAND}`,
        description: `Live pro builds, runes, match history and stats for${role} player ${name}${team}.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile',
        h1: `${name} — Pro Builds and Stats`,
        intro: `${roleSentence} View ${name}'s recent item builds, runes, skill orders, match history, solo queue rank and career statistics on Prosbase.`,
        jsonLd: [
            person,
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name, path },
            ]),
        ],
    }
}

export function teamMeta(
    siteUrl: string,
    path: string,
    t: { name: string; shortName: string | null; regionCode?: string | null; roster?: string[] },
): RouteMeta {
    const roster = t.roster?.length
        ? ` Current roster: ${t.roster.join(', ')}.`
        : ''
    const region = t.regionCode ? ` (${t.regionCode})` : ''

    const team: JsonLdNode = {
        '@type': 'SportsTeam',
        name: t.name,
        url: canonicalUrl(siteUrl, path),
        sport: 'League of Legends',
    }
    if (t.shortName) team.alternateName = t.shortName
    if (t.roster?.length) {
        team.athlete = t.roster.map(name => ({ '@type': 'Person', name }))
    }

    return {
        title: `${t.name} — Roster & Pro Builds | ${BRAND}`,
        description: `${t.name} roster, players and live pro builds on Prosbase.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'team'),
        ogType: 'website',
        h1: `${t.name} — Roster and Pro Builds`,
        intro: `${t.name}${region} is a professional League of Legends team.${roster} See each player's solo queue rank, recent pro builds and match history on Prosbase.`,
        jsonLd: [
            team,
            breadcrumbNode(siteUrl, [
                { name: 'Teams', path: '/teams' },
                { name: t.name, path },
            ]),
        ],
    }
}

export function leagueMeta(
    siteUrl: string,
    path: string,
    l: { name: string; teams?: string[] },
): RouteMeta {
    const teamList = l.teams?.length ? ` Active teams: ${l.teams.join(', ')}.` : ''

    return {
        title: `${l.name} — Teams & Players | ${BRAND}`,
        description: `${l.name} teams, players and pro builds on Prosbase.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'league'),
        ogType: 'website',
        h1: `${l.name} — Teams and Players`,
        intro: `${l.name} is a professional League of Legends league.${teamList} Open a team to see its roster, player ranks and recent pro builds.`,
        jsonLd: [
            {
                '@type': 'SportsOrganization',
                name: l.name,
                url: canonicalUrl(siteUrl, path),
                sport: 'League of Legends',
            },
            breadcrumbNode(siteUrl, [
                { name: 'Leagues', path: '/leagues' },
                { name: l.name, path },
            ]),
        ],
    }
}

export function esportsMatchMeta(
    siteUrl: string,
    path: string,
    m: { teams: string[]; league: string; blockName: string | null; startTime: string | null },
): RouteMeta {
    const matchup = m.teams.length >= 2 ? `${m.teams[0]} vs ${m.teams[1]}` : 'Match'
    const stage = [m.league, m.blockName].filter(Boolean).join(' ')

    const event: JsonLdNode = {
        '@type': 'SportsEvent',
        name: `${matchup} — ${stage}`,
        url: canonicalUrl(siteUrl, path),
        sport: 'League of Legends',
        competitor: m.teams.map(name => ({ '@type': 'SportsTeam', name })),
    }
    if (m.startTime) event.startDate = m.startTime

    return {
        title: `${matchup} — ${stage} | ${BRAND}`,
        description: `${matchup} in ${stage}: live score, in-game stats, lineups and replays on Prosbase.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'live'),
        ogType: 'website',
        h1: `${matchup} — ${stage}`,
        intro: `${matchup} in ${stage}. Series score, live gold and objectives, player stats and links to the broadcast and replays.`,
        jsonLd: [
            event,
            breadcrumbNode(siteUrl, [
                { name: 'Esports', path: '/esports' },
                { name: matchup, path },
            ]),
        ],
    }
}

export function championMeta(
    siteUrl: string,
    path: string,
    c: { name: string; title: string | null },
): RouteMeta {
    const epithet = c.title ? `, ${c.title},` : ''

    return {
        title: `${c.name} Pro Builds — Items, Runes & Skill Order | ${BRAND}`,
        description: `How pros build ${c.name}${c.title ? `, ${c.title}` : ''}: items, runes, summoner spells and skill order.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'champion'),
        ogType: 'website',
        h1: `${c.name} Pro Builds — Items, Runes and Skill Order`,
        intro: `See how professional League of Legends players build ${c.name}${epithet} including their most-picked item paths, rune setups, summoner spells and skill order, taken from recent pro solo queue games.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Champions', path: '/champions' },
                { name: c.name, path },
            ]),
        ],
    }
}

export type PlayerTab = 'stats' | 'probuilds' | 'pentakills' | 'records' | 'live'

export function playerTabMeta(
    siteUrl: string,
    path: string,
    tab: PlayerTab,
    p: { name: string; hasSummoners: boolean; hasPentakills: boolean },
): RouteMeta {
    const playerPath = path.replace(/\/[^/]+$/, '')
    const base = {
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile' as const,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name: p.name, path: playerPath },
            ]),
        ],
    }

    switch (tab) {
        case 'stats':
            return {
                title: `${p.name} Stats — Champion Stats by Tournament | ${BRAND}`,
                description: `${p.name}'s esports statistics: per-champion KDA, CS, damage, gold and kill participation by tournament.`,
                ...base,
                h1: `${p.name} Stats — Champion Stats by Tournament`,
                intro: `${p.name}'s professional statistics broken down by tournament and champion: KDA, creep score, damage, gold and kill participation.`,
            }
        case 'probuilds':
            return {
                title: `${p.name} Probuilds — Items, Runes & Skill Order | ${BRAND}`,
                description: `How ${p.name} builds: pro item paths, runes, summoner spells and skill order.`,
                ...base,
                noindex: p.hasSummoners ? undefined : true,
                h1: `${p.name} Probuilds — Items, Runes and Skill Order`,
                intro: `How ${p.name} builds in solo queue: item paths, rune setups, summoner spells and skill order from their most recent games.`,
            }
        case 'records':
            return {
                title: `${p.name} Records & Peak Rank | ${BRAND}`,
                description: `${p.name}'s peak rank, records and ranked stats on Prosbase.`,
                ...base,
                noindex: p.hasSummoners ? undefined : true,
                h1: `${p.name} Records and Peak Rank`,
                intro: `${p.name}'s peak solo queue rank, personal records and ranked statistics tracked on Prosbase.`,
            }
        case 'pentakills':
            return {
                title: `${p.name} Pentakills | ${BRAND}`,
                description: `${p.name}'s pentakill highlights on Prosbase.`,
                ...base,
                noindex: p.hasPentakills ? undefined : true,
                h1: `${p.name} Pentakills`,
                intro: `Pentakill highlight clips from ${p.name}, with the champion, patch and match each one happened in.`,
            }
        case 'live':
            return {
                title: `${p.name} Live Game | ${BRAND}`,
                description: `Is ${p.name} in a live game right now? Live match details on Prosbase.`,
                ...base,
                noindex: true,
                h1: `${p.name} Live Game`,
                intro: `Live match details for ${p.name}, including team compositions, runes and the build they are running.`,
            }
    }
}

const ROLE_LABELS: Record<string, string> = {
    top: 'Top Lane',
    jungle: 'Jungle',
    mid: 'Mid Lane',
    bot: 'Bot Lane',
    support: 'Support',
}

export function isKnownRole(role: string): boolean {
    return role.toLowerCase() in ROLE_LABELS
}

export function roleProsMeta(siteUrl: string, path: string, role: string): RouteMeta | null {
    const key = role.toLowerCase()
    const label = ROLE_LABELS[key]
    if (!label) return null

    return {
        title: `${label} Pros — Pro ${label} Players | ${BRAND}`,
        description: `Every professional League of Legends ${label.toLowerCase()} player tracked on Prosbase, with their team, league and solo queue accounts.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'pros'),
        ogType: 'website',
        h1: `Professional ${label} Players`,
        intro: `Professional League of Legends players who play ${label.toLowerCase()}, with the team and league they compete in and the solo queue accounts matched to them. Open a player to see their builds, records and current rank.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name: label, path },
            ]),
        ],
    }
}

export function regionLeaderboardMeta(
    siteUrl: string,
    path: string,
    region: { code: string; name: string },
): RouteMeta {
    return {
        title: `${region.code} Leaderboard — Top Ranked LoL Pros in ${region.name} | ${BRAND}`,
        description: `Solo queue leaderboard for professional League of Legends players on ${region.name} (${region.code}), ranked by LP with win rate, team and league.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        h1: `${region.name} Pro Player Leaderboard`,
        intro: `Professional League of Legends players ranked on the ${region.name} (${region.code}) solo queue ladder, with their current LP, win rate, team and league. Ranks refresh continuously from the Riot API.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Leaderboards', path: '/leaderboards' },
                { name: region.code, path },
            ]),
        ],
    }
}

export function patchProbuildsMeta(siteUrl: string, path: string, patch: string): RouteMeta {
    return {
        title: `Patch ${patch} Pro Builds — LoL Items, Runes & Skill Orders | ${BRAND}`,
        description: `Item builds, runes and skill orders professional League of Legends players used on patch ${patch}.`,
        canonical: canonicalUrl(siteUrl, path),
        ogImage: ogImageUrl(siteUrl, 'probuilds'),
        ogType: 'website',
        h1: `Patch ${patch} Pro Builds`,
        intro: `Item builds, runes, summoner spells and skill orders taken from professional League of Legends solo queue games played on patch ${patch}. Filter by champion, role, region or player.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Builds', path: '/probuilds' },
                { name: `Patch ${patch}`, path },
            ]),
        ],
    }
}
