import { useState } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Clipboard } from 'lucide-react'
import { cn } from '@/lib/cn.ts'
import { getTeamLogo, getPlayerHeroImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EsportsLiveBanner } from '@/features/esports/esports-live-banner.tsx'
import { Flag } from '@/components/flag.tsx'
import { Icon } from '@/components/icons.tsx'
import { LivePulse } from '@/components/live-pulse.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { SocialLinks } from '@/components/social-links.tsx'
import { isNotFound } from '@/lib/api.ts'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'
import { usePlayerQuery } from '@/pages/player/use-player.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { getStreamSource } from '@/pages/player/player.utils.ts'
import { CopyButton } from '@/components/copy-button.tsx'
import type { PlayerProfile } from '@prosbase/shared'

type PlayerTab = 'overview' | 'stats' | 'records' | 'probuilds' | 'pentakills' | 'live-game'

const TABS: Array<{ id: PlayerTab; label: string; icon?: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'stats', label: 'Stats' },
    { id: 'records', label: 'Records' },
    { id: 'probuilds', label: 'Probuilds', icon: 'probuilds' },
    { id: 'pentakills', label: 'Pentakills' },
    { id: 'live-game', label: 'Live Game' },
]

export function PlayerPage() {
    const { slug } = useParams()

    const { data: player, isLoading, error, refetch } = usePlayerQuery(slug)

    const hasSummoners = (player?.summoners?.length ?? 0) > 0
    const streamSource = getStreamSource(player)
    const hasStream = !!streamSource
    const hasDetailSections = hasSummoners || hasStream

    const { data: liveGame } = useQuery({ ...playerQueries.liveGame(slug ?? ''), enabled: !!slug })

    if (isLoading) return <Loading />
    if (isNotFound(error)) return <NotFoundPage />
    if (!player) return <ErrorMessage onRetry={() => void refetch()} />

    const visibleTabs = TABS.filter((tab) => {
        if (tab.id === 'stats') return true
        if (!hasSummoners) return tab.id === 'overview' && hasStream
        return true
    })

    return (
        <div className="flex flex-col gap-6">
            <PlayerHero player={player} />
            <EsportsLiveBanner teamSlug={player.team?.slug} />

            {hasDetailSections && (
                <>
                    {visibleTabs.length > 0 && (
                        <div className="w-full lg:w-fit flex flex-col lg:flex-row bg-pb-graymid rounded-xl p-1">
                            {visibleTabs.map((tab) => {
                                if (tab.id === 'live-game' && !liveGame) {
                                    return (
                                        <div
                                            key={tab.id}
                                            aria-disabled="true"
                                            className="px-4 min-w-20 h-10 text-sm gap-2 rounded-lg flex items-center justify-center font-semibold text-white/25 cursor-not-allowed select-none"
                                        >
                                            <Icon type="streams" className="w-4 h-4" />
                                            {tab.label}
                                        </div>
                                    )
                                }
                                const to =
                                    tab.id === 'overview'
                                        ? `/player/${slug}`
                                        : `/player/${slug}/${tab.id === 'live-game' ? 'live' : tab.id}`
                                return (
                                    <NavLink
                                        key={tab.id}
                                        to={to}
                                        end={tab.id === 'overview'}
                                        className={({ isActive }) =>
                                            cn(
                                                'px-4 min-w-20 h-10 text-sm gap-2 rounded-lg transition-colors flex items-center justify-center font-semibold text-white/70',
                                                isActive
                                                    ? 'bg-brand-700 text-white'
                                                    : 'bg-transparent hover:bg-pb-grayhover hover:text-white',
                                            )
                                        }
                                    >
                                        {tab.id === 'live-game' ? (
                                            <LivePulse />
                                        ) : tab.icon ? (
                                            <Icon type={tab.icon} className="w-4 h-4" />
                                        ) : null}
                                        {tab.label}
                                    </NavLink>
                                )
                            })}
                        </div>
                    )}

                    <Outlet />
                </>
            )}
        </div>
    )
}

function PlayerHero({ player }: { player: PlayerProfile }) {
    const [openedAt] = useState(() => Date.now())
    const age = player.birthdate ? Math.floor((openedAt - new Date(player.birthdate).getTime()) / 31557600000) : null

    return (
        <div className="relative overflow-hidden rounded-[32px] border border-white/5 bg-pb-graymid">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(167,242,5,0.18),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_35%)]" />
            <div className="relative grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_280px] gap-6 p-6 lg:p-8">
                <div className="rounded-[28px] overflow-hidden bg-pb-graydark border border-white/5 h-[260px] lg:h-[300px]">
                    <img
                        referrerPolicy="no-referrer"
                        src={getPlayerHeroImage(player.photo)}
                        alt={player.rosterName ?? ''}
                        fetchPriority="high"
                        className="w-full h-full object-cover object-top"
                    />
                </div>

                <div className="flex flex-col justify-between gap-6 min-w-0">
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-white/50">
                            <span>League of Legends</span>
                            <span className="text-brand-500">{player.role}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            {player.nationalities?.length ? (
                                player.nationalities.map((n) => <Flag key={n.code} code={n.code} className="!w-8 !h-5" />)
                            ) : (
                                <Flag code={null} className="!w-8 !h-5" />
                            )}
                            <h1 className="text-3xl lg:text-5xl font-black tracking-tight">{player.rosterName}</h1>
                            <div className="w-9 h-9 rounded-xl bg-brand-500/15 border border-brand-500/30 flex items-center justify-center">
                                <RoleIcon role={player.role} className="w-4 h-4 lg:w-5 lg:h-5" />
                            </div>
                            <CopyButton
                                value={`https://prosbase.com/player/${player.slug}`}
                                tooltip="Copy player link"
                                className="flex items-center justify-center w-9 h-9 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                            >
                                <Clipboard className="w-4 h-4" />
                            </CopyButton>
                        </div>

                        {player.realName && <p className="text-lg text-white/70 font-medium">{player.realName}</p>}

                        <div className="flex flex-wrap gap-2.5">
                            {player.team && (
                                <Link
                                    to={`/teams/${player.team.slug}`}
                                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 hover:bg-white/10 transition-colors"
                                >
                                    {player.team.logo && (
                                        <img
                                            referrerPolicy="no-referrer"
                                            src={getTeamLogo(player.team.logo, SMALL_IMAGE_WIDTH)}
                                            alt=""
                                            className="w-5 h-5 object-contain"
                                        />
                                    )}
                                    <span className="text-sm font-semibold">{player.team.name}</span>
                                </Link>
                            )}

                            {age && (
                                <div className="flex items-center rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white/70">
                                    {age} years old
                                </div>
                            )}
                        </div>
                    </div>

                    <SocialLinks links={player.socialLinks} />
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 h-fit">
                    <InfoCard label="Team" value={player.team?.name ?? 'Free Agent'} />
                    <InfoCard
                        label="Birthday"
                        value={
                            player.birthdate
                                ? new Date(player.birthdate).toLocaleDateString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric',
                                  })
                                : '-'
                        }
                    />
                </div>
            </div>
        </div>
    )
}

function InfoCard({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-white/5 bg-pb-graydark/70 px-4 py-4">
            <div className="text-2xs font-bold uppercase tracking-[0.24em] text-white/50">{label}</div>
            <div className="mt-2 text-sm font-semibold text-white/90 leading-snug">{value}</div>
        </div>
    )
}
