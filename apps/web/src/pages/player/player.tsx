import type { PlayerProfile } from '@prosbase/shared/player'

import { useQuery } from '@tanstack/react-query'
import { Clipboard } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router'

import { Icon, type IconType } from '@/components/icons/icon.tsx'
import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { CopyButton } from '@/components/ui/copy-button.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { Flag } from '@/components/ui/flag.tsx'
import { LivePulse } from '@/components/ui/live-pulse.tsx'
import { Loading } from '@/components/ui/loading.tsx'
import { EsportsLiveBanner } from '@/features/esports/esports-live-banner.tsx'
import { SocialLinks } from '@/features/social-links/social-links.tsx'
import { isNotFound } from '@/lib/api-core.ts'
import { cn } from '@/lib/cn.ts'
import { getPlayerHeroImage, getTeamLogo } from '@/lib/images.ts'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { getStreamSource } from '@/pages/player/player.utils.ts'
import { usePlayerQuery } from '@/pages/player/use-player.ts'

type PlayerTab =
    'live-game' | 'overview' | 'pentakills' | 'probuilds' | 'records' | 'stats'

const TABS: { icon?: IconType; id: PlayerTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'stats', label: 'Stats' },
    { id: 'records', label: 'Records' },
    { icon: 'probuilds', id: 'probuilds', label: 'Probuilds' },
    { id: 'pentakills', label: 'Pentakills' },
    { id: 'live-game', label: 'Live Game' },
]

export function PlayerPage() {
    const { slug } = useParams()

    const { data: player, error, isLoading, refetch } = usePlayerQuery(slug)

    const hasSummoners = (player?.summoners.length ?? 0) > 0
    const streamSource = getStreamSource(player)
    const hasStream = !!streamSource
    const hasDetailSections = hasSummoners || hasStream

    const { data: liveGame } = useQuery({
        ...playerQueries.liveGame(slug ?? ''),
        enabled: !!slug,
    })

    if (isLoading) return <Loading />
    if (isNotFound(error)) return <NotFoundPage />
    if (!player) return <ErrorMessage onRetry={() => void refetch()} />

    const visibleTabs = TABS.filter(tab => {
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
                            {visibleTabs.map(tab => {
                                if (tab.id === 'live-game' && !liveGame) {
                                    return (
                                        <div
                                            aria-disabled="true"
                                            className="px-4 min-w-20 h-10 text-sm gap-2 rounded-lg flex items-center justify-center font-semibold text-white/25 cursor-not-allowed select-none"
                                            key={tab.id}>
                                            <Icon
                                                className="w-4 h-4"
                                                type="streams"
                                            />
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
                                        className={({ isActive }) =>
                                            cn(
                                                'px-4 min-w-20 h-10 text-sm gap-2 rounded-lg transition-colors flex items-center justify-center font-semibold text-white/70',
                                                isActive
                                                    ? 'bg-brand-700 text-white'
                                                    : 'bg-transparent hover:bg-pb-grayhover hover:text-white'
                                            )
                                        }
                                        end={tab.id === 'overview'}
                                        key={tab.id}
                                        to={to}>
                                        {tab.id === 'live-game' ? (
                                            <LivePulse />
                                        ) : tab.icon ? (
                                            <Icon
                                                className="w-4 h-4"
                                                type={tab.icon}
                                            />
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

function InfoCard({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-white/5 bg-pb-graydark/70 px-4 py-4">
            <div className="text-2xs font-bold uppercase tracking-[0.24em] text-white/50">
                {label}
            </div>
            <div className="mt-2 text-sm font-semibold text-white/90 leading-snug">
                {value}
            </div>
        </div>
    )
}

function PlayerHero({ player }: { player: PlayerProfile }) {
    const [openedAt] = useState(() => Date.now())
    const age = player.birthdate
        ? Math.floor(
              (openedAt - new Date(player.birthdate).getTime()) / 31557600000
          )
        : null

    return (
        <div className="relative overflow-hidden rounded-[32px] border border-white/5 bg-pb-graymid">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(167,242,5,0.18),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_35%)]" />
            <div className="relative grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_280px] gap-6 p-6 lg:p-8">
                <div className="rounded-[28px] overflow-hidden bg-pb-graydark border border-white/5 h-[260px] lg:h-[300px]">
                    <img
                        alt={player.rosterName ?? ''}
                        className="w-full h-full object-cover object-top"
                        fetchPriority="high"
                        referrerPolicy="no-referrer"
                        src={getPlayerHeroImage(player.photo)}
                    />
                </div>

                <div className="flex flex-col justify-between gap-6 min-w-0">
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-white/50">
                            <span>League of Legends</span>
                            <span className="text-brand-500">
                                {player.role}
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            {player.nationalities.length ? (
                                player.nationalities.map(n => (
                                    <Flag
                                        className="!w-8 !h-5"
                                        code={n.code}
                                        key={n.code}
                                    />
                                ))
                            ) : (
                                <Flag className="!w-8 !h-5" code={null} />
                            )}
                            <h1 className="text-3xl lg:text-5xl font-black tracking-tight">
                                {player.rosterName}
                            </h1>
                            <div className="w-9 h-9 rounded-xl bg-brand-500/15 border border-brand-500/30 flex items-center justify-center">
                                <RoleIcon
                                    className="w-4 h-4 lg:w-5 lg:h-5"
                                    role={player.role}
                                />
                            </div>
                            <CopyButton
                                className="flex items-center justify-center w-9 h-9 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                                tooltip="Copy player link"
                                value={`https://prosbase.com/player/${player.slug}`}>
                                <Clipboard className="w-4 h-4" />
                            </CopyButton>
                        </div>

                        {player.realName && (
                            <p className="text-lg text-white/70 font-medium">
                                {player.realName}
                            </p>
                        )}

                        <div className="flex flex-wrap gap-2.5">
                            {player.team && (
                                <Link
                                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 hover:bg-white/10 transition-colors"
                                    to={`/teams/${player.team.slug}`}>
                                    {player.team.logo && (
                                        <img
                                            alt=""
                                            className="w-5 h-5 object-contain"
                                            referrerPolicy="no-referrer"
                                            src={getTeamLogo(player.team.logo)}
                                        />
                                    )}
                                    <span className="text-sm font-semibold">
                                        {player.team.name}
                                    </span>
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
                    <InfoCard
                        label="Team"
                        value={player.team?.name ?? 'Free Agent'}
                    />
                    <InfoCard
                        label="Birthday"
                        value={
                            player.birthdate
                                ? new Date(player.birthdate).toLocaleDateString(
                                      'en-US',
                                      {
                                          day: 'numeric',
                                          month: 'short',
                                          year: 'numeric',
                                      }
                                  )
                                : '-'
                        }
                    />
                </div>
            </div>
        </div>
    )
}
