import type { JsonLdNode, RouteMeta } from '@prosbase/shared/api'

import {
    BRAND,
    canonicalUrl,
    LEGAL_ENTITY,
    ogImageUrl,
    trimSlash,
} from './common.ts'

interface StaticEntry {
    description: string
    h1: string
    intro: string
    noindex?: boolean
    og: string
    title: string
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
