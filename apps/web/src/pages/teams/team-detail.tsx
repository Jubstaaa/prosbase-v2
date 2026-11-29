import { useQuery } from '@tanstack/react-query'
import useEmblaCarousel from 'embla-carousel-react'
import { Link, useParams } from 'react-router'

import type { ApiResult } from '@/lib/api.ts'

import { Icon } from '@/components/icons/icon.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { Loading } from '@/components/ui/loading.tsx'
import { EsportsLiveBanner } from '@/features/esports/esports-live-banner.tsx'
import { LeaderboardRow } from '@/features/leaderboard/leaderboard-row-cells.tsx'
import { SocialLinks } from '@/features/social-links/social-links.tsx'
import { isNotFound } from '@/lib/api-core.ts'
import { getTeamLogo } from '@/lib/images.ts'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

import { TeamEsports } from './team-esports.tsx'
import { teamQueries } from './team.queries.ts'

const ROLE_ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
const CORE_ROLE_SET = new Set(ROLE_ORDER)

type TeamPlayer = ApiResult<'team'>['players'][number]

export function TeamDetailPage() {
    const { slug } = useParams()

    const {
        data: team,
        error,
        isLoading,
        refetch,
    } = useQuery({ ...teamQueries.detail(slug ?? ''), enabled: !!slug })

    const sortedPlayers = sortByRole(team?.players ?? [])
    const corePlayers = sortedPlayers.filter(player =>
        CORE_ROLE_SET.has(normalizeRole(player.role))
    )
    const staffPlayers = sortedPlayers.filter(
        player => !CORE_ROLE_SET.has(normalizeRole(player.role))
    )
    const [badgeEmblaRef] = useEmblaCarousel({
        align: 'start',
        containScroll: 'trimSnaps',
        dragFree: true,
    })
    const [cardEmblaRef] = useEmblaCarousel({
        align: 'start',
        containScroll: 'trimSnaps',
        dragFree: true,
    })

    if (isLoading) return <Loading />
    if (isNotFound(error)) return <NotFoundPage />
    if (!team) return <ErrorMessage onRetry={() => void refetch()} />

    return (
        <div className="flex flex-col gap-8">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem] gap-6 items-center text-white w-full sm:bg-pb-graymid bg-none rounded-large overflow-hidden p-8">
                <div className="flex min-w-0 flex-col sm:flex-row gap-8">
                    {team.logo ? (
                        <img
                            alt={`${team.name} Logo`}
                            className="z-10 h-auto w-32 object-contain"
                            referrerPolicy="no-referrer"
                            src={getTeamLogo(team.logo)}
                        />
                    ) : (
                        <div className="w-32 h-32 bg-pb-graylight rounded-2xl" />
                    )}

                    <div className="flex min-w-0 flex-col justify-between gap-4 items-start">
                        <div className="flex flex-col items-start gap-2 w-full">
                            <div className="flex items-center justify-center gap-2 text-2xl font-bold">
                                {team.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold min-w-0 w-full">
                                <div className="flex items-center gap-1 shrink-0">
                                    <span className="opacity-80">
                                        {team.shortName}
                                    </span>
                                </div>
                                {team.leagues.length > 0 && (
                                    <>
                                        <span className="opacity-40 shrink-0">
                                            &mdash;
                                        </span>
                                        <span className="font-normal shrink-0">
                                            Playing in{' '}
                                        </span>
                                        <div
                                            className="w-full min-w-0 overflow-hidden cursor-grab touch-pan-x active:cursor-grabbing"
                                            ref={badgeEmblaRef}>
                                            <div className="flex gap-2 select-none">
                                                {team.leagues.map(league => (
                                                    <Link
                                                        className="max-w-[220px] shrink-0 truncate rounded-full border border-white/8 bg-pb-graylight px-3 py-1 text-sm font-semibold text-white/75 transition-colors hover:border-white/15 hover:text-white"
                                                        key={league.id}
                                                        to={`/leagues/${league.slug}`}>
                                                        {league.name}
                                                    </Link>
                                                ))}
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                        <SocialLinks links={team.socialLinks} />
                    </div>
                </div>
                {team.leagues.length > 0 && (
                    <div className="hidden sm:flex min-w-0 justify-start lg:justify-end">
                        <div
                            className="w-full max-w-[24rem] overflow-hidden cursor-grab touch-pan-x active:cursor-grabbing"
                            ref={cardEmblaRef}>
                            <div className="flex gap-4 select-none">
                                {team.leagues.map(league => (
                                    <Link
                                        className="flex h-28 w-28 shrink-0 flex-col items-center justify-center gap-3 rounded-2xl bg-pb-graylight p-4 xl:h-32 xl:w-32"
                                        key={league.id}
                                        title={league.name}
                                        to={`/leagues/${league.slug}`}>
                                        <Icon
                                            className="w-10 h-10 text-white/40"
                                            type="leagues"
                                        />
                                        <span className="max-w-full truncate text-center text-2xs font-bold leading-tight text-white/70">
                                            {league.shortName || league.name}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <EsportsLiveBanner teamSlug={team.slug} />
            <TeamEsports teamName={team.name} teamSlug={team.slug} />

            <TeamRosterSection players={corePlayers} title="Players" />
            <TeamRosterSection
                players={staffPlayers}
                title="Staff & Other Roles"
            />
        </div>
    )
}

function normalizeRole(role?: null | string) {
    const normalized = role?.toUpperCase() ?? ''
    if (normalized === 'MID') return 'MIDDLE'
    if (normalized === 'BOT' || normalized === 'ADC') return 'BOTTOM'
    if (normalized === 'SUPPORT') return 'UTILITY'
    return normalized
}

function sortByRole(players: TeamPlayer[]) {
    return [...players].sort((a, b) => {
        const aIdx = ROLE_ORDER.indexOf(normalizeRole(a.role))
        const bIdx = ROLE_ORDER.indexOf(normalizeRole(b.role))
        return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx)
    })
}

function TeamRosterSection({
    players,
    title,
}: {
    players: TeamPlayer[]
    title: string
}) {
    if (players.length === 0) return null

    return (
        <div className="flex flex-col gap-4">
            <h2 className="text-lg font-bold px-2">{title}</h2>
            <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
                {players.map((player, i) => (
                    <LeaderboardRow
                        index={i}
                        key={player.id}
                        row={{
                            leaguePoints: player.summoner?.leaguePoints ?? 0,
                            losses: player.summoner?.losses ?? 0,
                            player: {
                                ...player,
                                nationalities: player.nationalities.map(
                                    code => ({ code })
                                ),

                                team: null,
                            },
                            rank: player.summoner?.rank ?? null,
                            region: { code: player.summoner?.region ?? '-' },
                            wins: player.summoner?.wins ?? 0,
                        }}
                        showStats={!!player.summoner}
                        showTeam={false}
                    />
                ))}
            </div>
        </div>
    )
}
