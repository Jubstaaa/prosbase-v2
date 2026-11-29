import type { JsonLdNode, RouteMeta } from '@prosbase/shared/api'

const BRAND = 'Prosbase'
const LEGAL_ENTITY = 'TOGSEL-FZCO'

interface StaticEntry {
    description: string
    h1: string
    intro: string
    noindex?: boolean
    og: string
    title: string
}

export function canonicalUrl(siteUrl: string, path: string): string {
    return `${trimSlash(siteUrl)}${path}`
}

export function ogImageUrl(siteUrl: string, type: string): string {
    return `${trimSlash(siteUrl)}/og/${type}.png`
}

function breadcrumbNode(
    siteUrl: string,
    trail: { name: string; path: string }[]
): JsonLdNode {
    return {
        '@type': 'BreadcrumbList',
        'itemListElement': trail.map((item, index) => ({
            '@type': 'ListItem',
            'item': canonicalUrl(siteUrl, item.path),
            'name': item.name,
            'position': index + 1,
        })),
    }
}

function organizationNode(siteUrl: string): JsonLdNode {
    return {
        '@id': `${trimSlash(siteUrl)}/#organization`,
        '@type': 'Organization',
        'email': 'contact@prosbase.com',
        'legalName': LEGAL_ENTITY,
        'logo': `${trimSlash(siteUrl)}/logo.svg`,
        'name': BRAND,
        'sameAs': [
            'https://x.com/prosbase',
            'https://instagram.com/prosbase_',
            'https://discord.gg/XUtyAqXe',
        ],
        'url': `${trimSlash(siteUrl)}/`,
    }
}

function trimSlash(value: string): string {
    return value.replace(/\/+$/, '')
}

function websiteNode(siteUrl: string): JsonLdNode {
    return {
        '@id': `${trimSlash(siteUrl)}/#website`,
        '@type': 'WebSite',
        'name': BRAND,
        'potentialAction': {
            '@type': 'SearchAction',
            'query-input': 'required name=search_term_string',
            'target': {
                '@type': 'EntryPoint',
                'urlTemplate': `${trimSlash(siteUrl)}/search?q={search_term_string}`,
            },
        },
        'publisher': { '@id': `${trimSlash(siteUrl)}/#organization` },
        'url': `${trimSlash(siteUrl)}/`,
    }
}

const STATIC_ROUTES: Record<string, StaticEntry> = {
    '/': {
        description:
            'Live pro builds, leaderboards, pentakills and stats for League of Legends pro players.',

        h1: 'Track League of Legends pro players, builds and live games',
        intro: 'Prosbase tracks professional League of Legends players in solo queue. Ranked accounts, match history, item builds, runes, teams and streams from professional players across every major region — updated continuously.',
        og: 'default',
        title: `${BRAND} — LoL Pro Player Builds & Stats`,
    },
    '/about': {
        description:
            'Where Prosbase data comes from, how solo queue accounts are matched to professional players, how often each source refreshes, and how to report incorrect data.',
        h1: 'How Prosbase Works',
        intro: 'Where Prosbase data comes from, how professional players are matched to their solo queue accounts, how often each source refreshes, what each statistic measures, and how to report something that looks wrong.',
        og: 'default',
        title: `How Prosbase Works — Data Sources & Methodology | ${BRAND}`,
    },
    '/champions': {
        description:
            'Find pro builds, runes and item paths for every League of Legends champion.',
        h1: 'LoL Pro Builds by Champion',
        intro: 'Pick a champion to see how professional players build it: item paths, runes, summoner spells and skill order from their most recent games.',
        og: 'champion',
        title: `Champions — LoL Pro Builds by Champion | ${BRAND}`,
    },
    '/cookies': {
        description:
            'How Prosbase uses cookies and similar technologies, and how to control them.',
        h1: 'Cookie Policy',
        intro: 'How Prosbase uses cookies and similar technologies to recognise you, and how you can control them.',
        og: 'default',
        title: `Cookie Policy | ${BRAND}`,
    },
    '/create-profile': {
        description: 'Create your Prosbase profile.',
        h1: 'Create Your Prosbase Profile',
        intro: 'Link your solo queue account to a Prosbase profile.',
        noindex: true,
        og: 'default',
        title: `Create Profile | ${BRAND}`,
    },
    '/esports': {
        description:
            'Live scores, schedule and results for Worlds, MSI, LCK, LPL, LEC, LCS, TCL and more League of Legends esports leagues.',
        h1: 'LoL Esports',
        intro: 'Live professional League of Legends matches with in-game stats, upcoming series and recent results across the major leagues and international events.',
        og: 'live',
        title: `Esports — Live LoL Esports Scores & Schedule | ${BRAND}`,
    },
    '/ghosts': {
        description:
            'Solo queue accounts on Prosbase that are not yet matched to a professional player.',
        h1: 'Ghost Players',
        intro: 'High-elo accounts tracked on Prosbase that have not yet been matched to a professional player profile.',
        og: 'default',
        title: `Ghost Players — Unassigned LoL Accounts | ${BRAND}`,
    },
    '/leaderboards': {
        description:
            'Solo queue leaderboards for professional League of Legends players, filterable by region, role, country, league and team.',
        h1: 'LoL Pro Player Leaderboards',
        intro: 'Top ranked professional League of Legends players across all regions, with LP, win rate, team and league. Filter by region, role, country, league or team.',
        og: 'default',
        title: `Leaderboards — Top Ranked LoL Pros | ${BRAND}`,
    },
    '/leagues': {
        description:
            'Professional League of Legends leagues, their teams and players.',
        h1: 'LoL Pro Leagues',
        intro: 'Professional League of Legends leagues and regions, with the teams competing in each and the players on their rosters.',
        og: 'league',
        title: `Leagues — LoL Pro Leagues | ${BRAND}`,
    },
    '/live': {
        description:
            'See which professional League of Legends players are in a live game right now.',
        h1: 'LoL Pros In Game Now',
        intro: 'Professional League of Legends players currently in a solo queue game, with live match details, team compositions and the builds they are running.',
        og: 'live',
        title: `Live Games — LoL Pros In Game Now | ${BRAND}`,
    },
    '/pentakills': {
        description:
            'Watch pentakill highlight videos from professional League of Legends players.',
        h1: 'LoL Pro Pentakills',
        intro: 'Pentakill highlight clips from professional League of Legends players, with the champion, patch and match they happened in.',
        og: 'default',
        title: `Pentakills — LoL Pro Pentakill Videos | ${BRAND}`,
    },
    '/privacy-policy': {
        description: `How ${LEGAL_ENTITY} collects, uses and protects your personal information on Prosbase.`,
        h1: 'Privacy Policy',
        intro: `How ${LEGAL_ENTITY} collects, uses, discloses, retains and protects your personal information when you use Prosbase.`,
        og: 'default',
        title: `Privacy Policy | ${BRAND}`,
    },
    '/probuilds': {
        description:
            'Real-time item builds, runes and skill orders from professional League of Legends players.',
        h1: 'LoL Pro Builds',
        intro: 'Item builds, runes, summoner spells and skill orders taken from the most recent solo queue games of professional League of Legends players. Filter by champion, role, region and player.',
        og: 'probuilds',
        title: `Pro Builds — LoL Pro Player Builds | ${BRAND}`,
    },
    '/pros': {
        description:
            'Browse professional League of Legends players, their teams, ranks and builds.',
        h1: 'LoL Pro Players',
        intro: 'Every professional League of Legends player tracked on Prosbase, with their current team, role, region and solo queue rank. Open a player to see their builds, match history and career stats.',
        og: 'pros',
        title: `Pro Players — LoL Pros & Stats | ${BRAND}`,
    },
    '/search': {
        description:
            'Search professional League of Legends players, teams and leagues.',
        h1: 'Search Prosbase',
        intro: 'Search professional League of Legends players, teams and leagues.',
        noindex: true,
        og: 'default',
        title: `Search | ${BRAND}`,
    },
    '/streams': {
        description:
            'Watch live streams from professional League of Legends players.',
        h1: 'Live LoL Pro Streams',
        intro: 'Professional League of Legends players who are streaming right now, with viewer counts and the champion they are playing.',
        og: 'streams',
        title: `Streams — Live LoL Pro Streams | ${BRAND}`,
    },
    '/teams': {
        description:
            'Explore professional League of Legends teams, rosters and league affiliations.',
        h1: 'LoL Pro Teams',
        intro: 'Professional League of Legends teams with their active rosters, regions and league affiliations. Open a team to see each player’s rank and recent pro builds.',
        og: 'team',
        title: `Teams — LoL Pro Teams & Rosters | ${BRAND}`,
    },
    '/terms-of-service': {
        description: 'The terms that govern your use of Prosbase.',
        h1: 'Terms of Service',
        intro: 'The terms and conditions that govern your use of the Prosbase website and services.',
        og: 'default',
        title: `Terms of Service | ${BRAND}`,
    },
}

const NOINDEX_PREFIXES = ['/dashboard', '/stream-overlay']

export type PlayerTab =
    'live' | 'pentakills' | 'probuilds' | 'records' | 'stats'

export function championMeta(
    siteUrl: string,
    path: string,
    c: { name: string; title: null | string }
): RouteMeta {
    const epithet = c.title ? `, ${c.title},` : ''

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `How pros build ${c.name}${c.title ? `, ${c.title}` : ''}: items, runes, summoner spells and skill order.`,
        h1: `${c.name} Pro Builds — Items, Runes and Skill Order`,
        intro: `See how professional League of Legends players build ${c.name}${epithet} including their most-picked item paths, rune setups, summoner spells and skill order, taken from recent pro solo queue games.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Champions', path: '/champions' },
                { name: c.name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'champion'),
        ogType: 'website',
        title: `${c.name} Pro Builds — Items, Runes & Skill Order | ${BRAND}`,
    }
}

export function esportsMatchMeta(
    siteUrl: string,
    path: string,
    m: {
        blockName: null | string
        league: string
        startTime: null | string
        teams: string[]
    }
): RouteMeta {
    const matchup =
        m.teams.length >= 2 ? `${m.teams[0]} vs ${m.teams[1]}` : 'Match'
    const stage = [m.league, m.blockName].filter(Boolean).join(' ')

    const event: JsonLdNode = {
        '@type': 'SportsEvent',
        'competitor': m.teams.map(name => ({ '@type': 'SportsTeam', name })),
        'name': `${matchup} — ${stage}`,
        'sport': 'League of Legends',
        'url': canonicalUrl(siteUrl, path),
    }
    if (m.startTime) event.startDate = m.startTime

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `${matchup} in ${stage}: live score, in-game stats, lineups and replays on Prosbase.`,
        h1: `${matchup} — ${stage}`,
        intro: `${matchup} in ${stage}. Series score, live gold and objectives, player stats and links to the broadcast and replays.`,
        jsonLd: [
            event,
            breadcrumbNode(siteUrl, [
                { name: 'Esports', path: '/esports' },
                { name: matchup, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'live'),
        ogType: 'website',
        title: `${matchup} — ${stage} | ${BRAND}`,
    }
}

export function leagueMeta(
    siteUrl: string,
    path: string,
    l: { name: string; teams?: string[] }
): RouteMeta {
    const teamList = l.teams?.length
        ? ` Active teams: ${l.teams.join(', ')}.`
        : ''

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `${l.name} teams, players and pro builds on Prosbase.`,
        h1: `${l.name} — Teams and Players`,
        intro: `${l.name} is a professional League of Legends league.${teamList} Open a team to see its roster, player ranks and recent pro builds.`,
        jsonLd: [
            {
                '@type': 'SportsOrganization',
                'name': l.name,
                'sport': 'League of Legends',
                'url': canonicalUrl(siteUrl, path),
            },
            breadcrumbNode(siteUrl, [
                { name: 'Leagues', path: '/leagues' },
                { name: l.name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'league'),
        ogType: 'website',
        title: `${l.name} — Teams & Players | ${BRAND}`,
    }
}

export function notFoundMeta(siteUrl: string, path: string): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description: 'The page you are looking for does not exist on Prosbase.',
        h1: 'Page Not Found',
        intro: 'The page you are looking for does not exist. Browse pro players, teams, leagues and champion builds from the links below.',
        noindex: true,
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        status: 404,
        title: `Page Not Found | ${BRAND}`,
    }
}

export function playerMeta(
    siteUrl: string,
    path: string,
    p: {
        realName: null | string
        role: null | string
        rosterName: null | string
        teamName: null | string
    }
): RouteMeta {
    const name = p.rosterName || p.realName || 'Player'
    const team = p.teamName ? ` for ${p.teamName}` : ''
    const role = p.role ? ` ${p.role}` : ''
    const roleSentence = p.role
        ? `${name} is a professional League of Legends ${p.role.toLowerCase()} player${team}.`
        : `${name} is a professional League of Legends player${team}.`

    const person: JsonLdNode = {
        '@type': 'Person',
        'jobTitle': 'Professional League of Legends Player',
        name,
        'url': canonicalUrl(siteUrl, path),
    }
    if (p.realName && p.rosterName && p.realName !== p.rosterName)
        person.alternateName = p.realName
    if (p.teamName)
        person.memberOf = { '@type': 'SportsTeam', 'name': p.teamName }

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Live pro builds, runes, match history and stats for${role} player ${name}${team}.`,
        h1: `${name} — Pro Builds and Stats`,
        intro: `${roleSentence} View ${name}'s recent item builds, runes, skill orders, match history, solo queue rank and career statistics on Prosbase.`,
        jsonLd: [
            person,
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile',
        title: `${name} — Pro Builds & Stats | ${BRAND}`,
    }
}

export function playerTabMeta(
    siteUrl: string,
    path: string,
    tab: PlayerTab,
    p: { hasPentakills: boolean; hasSummoners: boolean; name: string }
): RouteMeta {
    const playerPath = path.replace(/\/[^/]+$/, '')
    const base = {
        canonical: canonicalUrl(siteUrl, path),
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name: p.name, path: playerPath },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'player'),
        ogType: 'profile' as const,
    }

    switch (tab) {
        case 'live':
            return {
                description: `Is ${p.name} in a live game right now? Live match details on Prosbase.`,
                title: `${p.name} Live Game | ${BRAND}`,
                ...base,
                h1: `${p.name} Live Game`,
                intro: `Live match details for ${p.name}, including team compositions, runes and the build they are running.`,
                noindex: true,
            }
        case 'pentakills':
            return {
                description: `${p.name}'s pentakill highlights on Prosbase.`,
                title: `${p.name} Pentakills | ${BRAND}`,
                ...base,
                h1: `${p.name} Pentakills`,
                intro: `Pentakill highlight clips from ${p.name}, with the champion, patch and match each one happened in.`,
                noindex: p.hasPentakills ? undefined : true,
            }
        case 'probuilds':
            return {
                description: `How ${p.name} builds: pro item paths, runes, summoner spells and skill order.`,
                title: `${p.name} Probuilds — Items, Runes & Skill Order | ${BRAND}`,
                ...base,
                h1: `${p.name} Probuilds — Items, Runes and Skill Order`,
                intro: `How ${p.name} builds in solo queue: item paths, rune setups, summoner spells and skill order from their most recent games.`,
                noindex: p.hasSummoners ? undefined : true,
            }
        case 'records':
            return {
                description: `${p.name}'s peak rank, records and ranked stats on Prosbase.`,
                title: `${p.name} Records & Peak Rank | ${BRAND}`,
                ...base,
                h1: `${p.name} Records and Peak Rank`,
                intro: `${p.name}'s peak solo queue rank, personal records and ranked statistics tracked on Prosbase.`,
                noindex: p.hasSummoners ? undefined : true,
            }
        case 'stats':
            return {
                description: `${p.name}'s esports statistics: per-champion KDA, CS, damage, gold and kill participation by tournament.`,
                title: `${p.name} Stats — Champion Stats by Tournament | ${BRAND}`,
                ...base,
                h1: `${p.name} Stats — Champion Stats by Tournament`,
                intro: `${p.name}'s professional statistics broken down by tournament and champion: KDA, creep score, damage, gold and kill participation.`,
            }
    }
}

export function redirectMeta(siteUrl: string, target: string): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, target),
        description: '',
        noindex: true,
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        redirect: target,
        status: 301,
        title: BRAND,
    }
}

export function staticMeta(siteUrl: string, path: string): null | RouteMeta {
    const entry = STATIC_ROUTES[path]
    if (entry) {
        return {
            canonical: canonicalUrl(siteUrl, path),
            description: entry.description,
            h1: entry.h1,
            intro: entry.intro,
            jsonLd:
                path === '/'
                    ? [organizationNode(siteUrl), websiteNode(siteUrl)]
                    : undefined,
            noindex: entry.noindex,
            ogImage: ogImageUrl(siteUrl, entry.og),
            ogType: 'website',
            title: entry.title,
        }
    }

    if (
        NOINDEX_PREFIXES.some(
            prefix => path === prefix || path.startsWith(`${prefix}/`)
        )
    ) {
        return {
            canonical: canonicalUrl(siteUrl, path),
            description: '',
            noindex: true,
            ogImage: ogImageUrl(siteUrl, 'default'),
            ogType: 'website',
            title: BRAND,
        }
    }

    return null
}

export function teamMeta(
    siteUrl: string,
    path: string,
    t: {
        name: string
        regionCode?: null | string
        roster?: string[]
        shortName: null | string
    }
): RouteMeta {
    const roster = t.roster?.length
        ? ` Current roster: ${t.roster.join(', ')}.`
        : ''
    const region = t.regionCode ? ` (${t.regionCode})` : ''

    const team: JsonLdNode = {
        '@type': 'SportsTeam',
        'name': t.name,
        'sport': 'League of Legends',
        'url': canonicalUrl(siteUrl, path),
    }
    if (t.shortName) team.alternateName = t.shortName
    if (t.roster?.length) {
        team.athlete = t.roster.map(name => ({ '@type': 'Person', name }))
    }

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `${t.name} roster, players and live pro builds on Prosbase.`,
        h1: `${t.name} — Roster and Pro Builds`,
        intro: `${t.name}${region} is a professional League of Legends team.${roster} See each player's solo queue rank, recent pro builds and match history on Prosbase.`,
        jsonLd: [
            team,
            breadcrumbNode(siteUrl, [
                { name: 'Teams', path: '/teams' },
                { name: t.name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'team'),
        ogType: 'website',
        title: `${t.name} — Roster & Pro Builds | ${BRAND}`,
    }
}

export function unavailableMeta(siteUrl: string, path: string): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description:
            'Prosbase data is temporarily unavailable. Please try again shortly.',
        h1: 'Temporarily Unavailable',
        intro: 'Live data is temporarily unavailable. Please try again in a few moments.',
        noindex: true,
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        status: 503,
        title: `${BRAND} — Temporarily Unavailable`,
    }
}

const ROLE_LABELS: Record<string, string> = {
    bot: 'Bot Lane',
    jungle: 'Jungle',
    mid: 'Mid Lane',
    support: 'Support',
    top: 'Top Lane',
}

export function patchProbuildsMeta(
    siteUrl: string,
    path: string,
    patch: string
): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Item builds, runes and skill orders professional League of Legends players used on patch ${patch}.`,
        h1: `Patch ${patch} Pro Builds`,
        intro: `Item builds, runes, summoner spells and skill orders taken from professional League of Legends solo queue games played on patch ${patch}. Filter by champion, role, region or player.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Builds', path: '/probuilds' },
                { name: `Patch ${patch}`, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'probuilds'),
        ogType: 'website',
        title: `Patch ${patch} Pro Builds — LoL Items, Runes & Skill Orders | ${BRAND}`,
    }
}

export function regionLeaderboardMeta(
    siteUrl: string,
    path: string,
    region: { code: string; name: string }
): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Solo queue leaderboard for professional League of Legends players on ${region.name} (${region.code}), ranked by LP with win rate, team and league.`,
        h1: `${region.name} Pro Player Leaderboard`,
        intro: `Professional League of Legends players ranked on the ${region.name} (${region.code}) solo queue ladder, with their current LP, win rate, team and league. Ranks refresh continuously from the Riot API.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Leaderboards', path: '/leaderboards' },
                { name: region.code, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        title: `${region.code} Leaderboard — Top Ranked LoL Pros in ${region.name} | ${BRAND}`,
    }
}

export function roleProsMeta(
    siteUrl: string,
    path: string,
    role: string
): null | RouteMeta {
    const key = role.toLowerCase()
    const label = ROLE_LABELS[key]
    if (!label) return null

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Every professional League of Legends ${label.toLowerCase()} player tracked on Prosbase, with their team, league and solo queue accounts.`,
        h1: `Professional ${label} Players`,
        intro: `Professional League of Legends players who play ${label.toLowerCase()}, with the team and league they compete in and the solo queue accounts matched to them. Open a player to see their builds, records and current rank.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name: label, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'pros'),
        ogType: 'website',
        title: `${label} Pros — Pro ${label} Players | ${BRAND}`,
    }
}
