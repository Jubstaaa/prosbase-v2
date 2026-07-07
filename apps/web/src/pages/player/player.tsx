import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Clipboard } from 'lucide-react'
import { api } from '@/lib/api.ts'
import { cn, getPlayerImage, getTeamLogo } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { Icon } from '@/components/icons.tsx'
import { LivePulse } from '@/components/live-pulse.tsx'
import { LiveGamePanel } from '@/components/live-game-panel.tsx'
import { PlayerProbuilds } from '@/components/player-probuilds.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { SocialLinks } from '@/components/social-links.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'
import { PlayerOverviewTab } from '@/pages/player/player-overview.tsx'
import { PlayerRecordsTab } from '@/pages/player/player-records.tsx'
import { PlayerPentakillsTab } from '@/pages/player/player-pentakills.tsx'

type PlayerTab = 'overview' | 'records' | 'probuilds' | 'pentakills' | 'live-game'

const TABS: Array<{ id: PlayerTab; label: string; icon?: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'records', label: 'Records' },
    { id: 'probuilds', label: 'Probuilds', icon: 'probuilds' },
    { id: 'pentakills', label: 'Pentakills' },
    { id: 'live-game', label: 'Live Game' },
]

function getStreamSource(player: any) {
    if (player?.stream) {
        return { type: 'live' as const, stream: player.stream }
    }

    const twitchLink = player?.socialLinks?.find((link: any) => link.platform === 'TWITCH' || link.link?.includes('twitch.tv/'))
    if (twitchLink) {
        return { type: 'social' as const, platform: 'TWITCH', link: twitchLink.link }
    }

    return null
}

export function PlayerPage() {
    const { slug } = useParams()
    const [activeTab, setActiveTab] = useState<PlayerTab>('overview')

    const { data: player, isLoading, isError, error } = useQuery({
        queryKey: ['player', slug],
        queryFn: () => api.player(slug!),
        enabled: !!slug,
    })

    const hasSummoners = (player?.summoners?.length ?? 0) > 0
    const streamSource = getStreamSource(player)
    const hasStream = !!streamSource
    const hasDetailSections = hasSummoners || hasStream

    const { data: overview } = useQuery({
        queryKey: ['player-overview', slug],
        queryFn: () => api.playerOverview(slug!),
        enabled: !!slug,
    })

    const { data: liveGame } = useQuery({
        queryKey: ['player-live-game', slug],
        queryFn: () => api.playerLiveGame(slug!),
        enabled: !!slug,
    })

    const { data: records } = useQuery({
        queryKey: ['player-records', slug],
        queryFn: () => api.playerRecords(slug!),
        enabled: !!slug,
    })

    useEffect(() => {
        if (activeTab === 'live-game' && !liveGame) {
            setActiveTab('overview')
        }
    }, [activeTab, liveGame])

    useEffect(() => {
        if (!hasSummoners && activeTab !== 'overview') {
            setActiveTab('overview')
        }
    }, [activeTab, hasSummoners])

    if (isLoading) return <Loading />
    if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
    if (isError || !player) return <ErrorMessage />

    const visibleTabs = TABS.filter((tab) => {
        if (!hasSummoners) return tab.id === 'overview' && hasStream
        if (tab.id === 'live-game') return !!liveGame
        return true
    })

    return (
        <div className="flex flex-col gap-6">
            <PlayerHero player={player} />

            {hasDetailSections && (
                <>
                    {visibleTabs.length > 0 && (
                        <div className="w-full lg:w-fit flex flex-col lg:flex-row bg-pb-graymid rounded-xl p-1">
                            {visibleTabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        'px-4 min-w-20 h-10 text-sm gap-2 rounded-lg transition-colors flex items-center justify-center font-semibold text-white/70',
                                        activeTab === tab.id ? 'bg-brand-500 text-white' : 'bg-transparent hover:bg-pb-grayhover hover:text-white',
                                    )}
                                >
                                    {tab.id === 'live-game' ? (
                                        <LivePulse />
                                    ) : tab.icon ? (
                                        <Icon type={tab.icon} className="w-4 h-4" />
                                    ) : null}
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {activeTab === 'overview' && hasDetailSections && <PlayerOverviewTab player={player} overview={overview} streamSource={streamSource} />}
                    {activeTab === 'records' && hasSummoners && <PlayerRecordsTab records={records} />}
                    {activeTab === 'probuilds' && hasSummoners && <PlayerProbuilds playerSlug={player.slug} />}
                    {activeTab === 'pentakills' && hasSummoners && <PlayerPentakillsTab playerSlug={player.slug} />}
                    {activeTab === 'live-game' && liveGame && (
                        <LiveGamePanel
                            queryKey={['player-live-game', slug]}
                            queryFn={() => api.playerLiveGame(player.slug)}
                            emptyMessage="This player is not currently in a live game"
                        />
                    )}
                </>
            )}
        </div>
    )
}

function PlayerHero({ player }: { player: any }) {
    const age = player.birthdate
        ? Math.floor((Date.now() - new Date(player.birthdate).getTime()) / 31557600000)
        : null

    const handleCopy = () => {
        navigator.clipboard.writeText(`https://prosbase.com/player/${player.slug}`)
    }

    return (
        <div className="relative overflow-hidden rounded-[32px] border border-white/5 bg-pb-graymid">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(167,242,5,0.18),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_35%)]" />
            <div className="relative grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_280px] gap-6 p-6 lg:p-8">
                <div className="rounded-[28px] overflow-hidden bg-pb-graydark border border-white/5 h-[260px] lg:h-[300px]">
                    <img referrerPolicy="no-referrer"
                        src={getPlayerImage(player.photo)}
                        alt={player.rosterName}
                        className="w-full h-full object-cover object-top"
                    />
                </div>

                <div className="flex flex-col justify-between gap-6 min-w-0">
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-white/35">
                            <span>League of Legends</span>
                            <span className="text-brand-500">{player.role}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            {player.nationalities?.map((n: any) => (
                                <Flag key={n.code} code={n.code} className="!w-8 !h-5" />
                            ))}
                            <h1 className="text-3xl lg:text-5xl font-black tracking-tight">{player.rosterName}</h1>
                            <div className="w-9 h-9 rounded-xl bg-brand-500/15 border border-brand-500/30 flex items-center justify-center">
                                <RoleIcon role={player.role} className="w-4 h-4 lg:w-5 lg:h-5" />
                            </div>
                            <button
                                onClick={handleCopy}
                                className="flex items-center justify-center w-9 h-9 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                                title="Copy player link"
                            >
                                <Clipboard className="w-4 h-4" />
                            </button>
                        </div>

                        {player.realName && (
                            <p className="text-lg text-white/70 font-medium">{player.realName}</p>
                        )}

                        <div className="flex flex-wrap gap-2.5">
                            {player.team && (
                                <Link
                                    to={`/teams/${player.team.slug}`}
                                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 hover:bg-white/10 transition-colors"
                                >
                                    {player.team.logo && (
                                        <img referrerPolicy="no-referrer"
                                            src={getTeamLogo(player.team.logo)}
                                            alt={player.team.name}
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
                        value={player.birthdate ? new Date(player.birthdate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'}
                    />
                </div>
            </div>
        </div>
    )
}

function InfoCard({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-white/5 bg-pb-graydark/70 px-4 py-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/35">{label}</div>
            <div className="mt-2 text-sm font-semibold text-white/90 leading-snug">{value}</div>
        </div>
    )
}

function extractYoutubeId(url: string) {
    try {
        const parsed = new URL(url)
        if (parsed.hostname.includes('youtu.be')) {
            return parsed.pathname.replace('/', '')
        }
        if (parsed.pathname.startsWith('/shorts/')) {
            return parsed.pathname.split('/')[2] ?? null
        }
        return parsed.searchParams.get('v')
    } catch {
        return null
    }
}

