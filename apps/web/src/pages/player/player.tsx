import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { sortBy } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { cn, formatRank, getPlayerImage, getRankImage, getTeamLogo, timeAgo } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { Icon } from '@/components/icons.tsx'
import { LiveGamePanel } from '@/components/live-game-panel.tsx'
import { PlayerProbuilds } from '@/components/player-probuilds.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { SocialLinks } from '@/components/social-links.tsx'

type PlayerTab = 'overview' | 'probuilds' | 'live-game'

const TABS: Array<{ id: PlayerTab; label: string; icon?: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'probuilds', label: 'Probuilds', icon: 'probuilds' },
    { id: 'live-game', label: 'Live Game' },
]

export function PlayerPage() {
    const { slug } = useParams()
    const [activeTab, setActiveTab] = useState<PlayerTab>('overview')

    const { data: player, isLoading, isError } = useQuery({
        queryKey: ['player', slug],
        queryFn: () => api.player(slug!),
        enabled: !!slug,
    })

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

    useEffect(() => {
        if (activeTab === 'live-game' && !liveGame) {
            setActiveTab('overview')
        }
    }, [activeTab, liveGame])

    if (isLoading) return <Loading />
    if (isError || !player) return <ErrorMessage />

    const visibleTabs = TABS.filter((tab) => tab.id !== 'live-game' || !!liveGame)

    return (
        <div className="flex flex-col gap-6">
            <PlayerHero player={player} />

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
                            <span className="relative w-4 h-4 flex items-center justify-center" aria-hidden="true">
                                <span className="w-2.5 h-2.5 bg-red-500 rounded-full z-10 relative" />
                                <span className="absolute inset-0 rounded-full bg-red-500/40 animate-ping" />
                            </span>
                        ) : tab.icon ? (
                            <Icon type={tab.icon} className="w-4 h-4" />
                        ) : null}
                        {tab.label}
                    </button>
                ))}
            </div>

            {activeTab === 'overview' && <PlayerOverviewTab player={player} overview={overview} />}
            {activeTab === 'probuilds' && <PlayerProbuilds playerSlug={player.slug} />}
            {activeTab === 'live-game' && liveGame && (
                <LiveGamePanel
                    queryKey={['player-live-game', slug]}
                    queryFn={() => api.playerLiveGame(player.slug)}
                    emptyMessage="This player is not currently in a live game"
                />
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
                    <img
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
                                <Icon type="arrow-right" className="w-4 h-4 rotate-[-45deg]" />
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
                                        <img
                                            src={getTeamLogo(player.team.logo)}
                                            alt={player.team.name}
                                            className="w-5 h-5 object-contain"
                                        />
                                    )}
                                    <span className="text-sm font-semibold">{player.team.name}</span>
                                </Link>
                            )}

                            {player.leagues?.[0] && (
                                <Link
                                    to={`/leagues/${player.leagues[0].slug}`}
                                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 hover:bg-white/10 transition-colors"
                                >
                                    <Icon type="leagues" className="w-4 h-4 text-white/40" />
                                    <span className="text-sm font-semibold">{player.leagues[0].name}</span>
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

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                    <InfoCard label="Role" value={String(player.role ?? '-').toUpperCase()} />
                    <InfoCard label="Team" value={player.team?.name ?? 'Free Agent'} />
                    <InfoCard label="League" value={player.leagues?.[0]?.name ?? 'Unassigned'} />
                    <InfoCard
                        label="Birthday"
                        value={player.birthdate ? new Date(player.birthdate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'}
                    />
                </div>
            </div>
        </div>
    )
}

function PlayerOverviewTab({ player, overview }: { player: any; overview?: any }) {
    const sortedAccounts = useMemo(() => sortBy(player.summoners ?? [], 'leaguePoints').reverse(), [player.summoners])
    const selectedAccountId = overview?.summary?.selectedAccountId
    const selectedAccount = overview?.accounts?.find((account: any) => account.id === selectedAccountId) ?? overview?.accounts?.[0]

    return (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
            <div className="flex flex-col gap-6">
                <div className="bg-pb-graymid rounded-[28px] border border-white/5 p-5 lg:p-6">
                    <OverviewSummaryCard player={player} overview={overview} selectedAccount={selectedAccount} />
                </div>

                <div className="bg-pb-graymid rounded-[28px] border border-white/5 p-5 lg:p-6">
                    <div className="mb-5">
                        <h2 className="text-lg font-bold">Accounts</h2>
                        <p className="text-sm text-white/40">Tracked ranked accounts connected to this player</p>
                    </div>

                    <div className="flex flex-col gap-3">
                        {sortedAccounts.length > 0 ? (
                            sortedAccounts.map((summoner: any) => (
                                <SummonerCard
                                    key={summoner.id}
                                    summoner={summoner}
                                    overviewAccount={overview?.accounts?.find((account: any) => account.id === summoner.id)}
                                />
                            ))
                        ) : (
                            <div className="text-sm text-white/40">No connected accounts yet.</div>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex flex-col gap-6">
                <PlayerStreamCard stream={player.stream} />
            </div>
        </div>
    )
}

function OverviewSummaryCard({ player, overview, selectedAccount }: { player: any; overview?: any; selectedAccount?: any }) {
    const summary = overview?.summary
    const accountLabel = selectedAccount ? `${selectedAccount.gameName}#${selectedAccount.tagLine}` : null
    const currentRank = summary?.currentRank?.rank ?? null
    const currentLp = summary?.currentRank?.leaguePoints ?? 0
    const seasonPeakRank = summary?.seasonPeak?.rank ?? null
    const seasonPeakLp = summary?.seasonPeak?.leaguePoints ?? 0
    const allTimePeakRank = summary?.allTimePeak?.rank ?? null
    const allTimePeakLp = summary?.allTimePeak?.leaguePoints ?? 0

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                    {selectedAccount?.profileIcon ? (
                        <img
                            src={`https://cdn.prosbase.com/profileicon/${selectedAccount.profileIcon}.webp`}
                            alt={accountLabel ?? player.rosterName}
                            className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                        />
                    ) : (
                        <div className="w-16 h-16 rounded-xl bg-pb-graydark border border-white/5" />
                    )}

                    <div className="min-w-0">
                        <div className="text-xl font-bold truncate">
                            {player.rosterName}
                            {player.realName ? ` (${player.realName})` : ''}
                        </div>
                        <div className="text-xs font-medium tracking-wide uppercase text-white/55">
                            Ranked Overview
                        </div>
                        {accountLabel && (
                            <div className="mt-2 flex items-center gap-2 text-[11px] font-semibold text-white/70">
                                <span>{accountLabel}</span>
                                <span className="text-brand-500">{selectedAccount.region}</span>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex flex-col items-start lg:items-end gap-2">
                    <div className="flex items-center gap-3">
                        <img
                            src={getRankImage(currentRank)}
                            alt={currentRank ?? 'Unranked'}
                            className="w-10 h-10 object-contain"
                        />
                        <div className="flex flex-col">
                            <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/35">Current Rank</span>
                            <span className="text-sm font-bold text-[#65e2f3]">{formatRank(currentRank)}</span>
                            <span className="text-xs font-semibold text-white/70">{currentLp} LP</span>
                        </div>
                    </div>
                    {summary?.lastUpdated && (
                        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/35">
                            Updated {timeAgo(summary.lastUpdated)}
                        </span>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                <StatCard label="Current Rank" value={`${formatRank(currentRank)} ${currentLp} LP`} />
                <StatCard label="Season Peak" value={`${formatRank(seasonPeakRank)} ${seasonPeakLp} LP`} />
                <StatCard label="All Time Peak" value={`${formatRank(allTimePeakRank)} ${allTimePeakLp} LP`} />
                <StatCard label="Win Rate" value={summary ? `${summary.winRate}% • ${summary.totalWins}W ${summary.totalLosses}L` : '-'} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <InfoCard label="Nationality" value={player.nationalities?.map((n: any) => n.code).join(', ') || '-'} />
                <InfoCard label="Current Team" value={player.team?.name || 'Free Agent'} />
                <InfoCard label="Current League" value={player.leagues?.[0]?.name || '-'} />
                <InfoCard label="Role" value={String(player.role ?? '-').toUpperCase()} />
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

function StatCard({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-white/5 bg-pb-graydark px-4 py-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/35">{label}</div>
            <div className="mt-2 text-sm font-semibold text-white">{value}</div>
        </div>
    )
}

function SummonerCard({ summoner, overviewAccount }: { summoner: any; overviewAccount?: any }) {
    const wins = summoner.wins ?? 0
    const losses = summoner.losses ?? 0
    const total = wins + losses
    const winRate = total > 0 ? ((wins / total) * 100).toFixed(1) : '0.0'
    const role = overviewAccount?.role || 'bot'
    const countryCode = overviewAccount?.countryCode || null

    return (
        <div className="rounded-2xl border border-white/5 bg-pb-graydark p-4">
            <div className="flex items-center gap-4">
                <img
                    src={getRankImage(summoner.rank)}
                    className="w-16 h-16 object-contain flex-shrink-0"
                    alt={summoner.rank}
                />
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold truncate">{summoner.gameName}#{summoner.tagLine}</span>
                        <span className="text-[10px] font-bold text-brand-500">{summoner.region?.code}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-sm flex-wrap">
                        <span className="font-bold text-[#65e2f3]">{formatRank(summoner.rank)}</span>
                        <span className="font-semibold">{summoner.leaguePoints} LP</span>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-white/55 flex-wrap">
                        <span>{total} Games</span>
                        <span className="text-pb-green font-semibold">{wins}W</span>
                        <span className="text-pb-red font-semibold">{losses}L</span>
                        <span className="font-bold text-white">{winRate}% WR</span>
                    </div>
                </div>
                <div className="hidden sm:block w-24 h-2 bg-pb-graymid rounded-full overflow-hidden">
                    <div className="h-full bg-[#A7F205]" style={{ width: `${winRate}%` }} />
                </div>
            </div>

            <div className="flex flex-row lg:flex-col items-start border-y border-white/5 w-full py-4 mt-4 gap-2">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 uppercase text-xs font-bold w-full">
                    <AccountMeta icon={<Icon type="leagues" className="w-4 h-4" />} text={summoner.region?.code ?? summoner.region} tagLine={summoner.tagLine} />
                    <AccountMeta icon={<RoleIcon role={role} className="w-4 h-4" />} text={role} tagLine={summoner.tagLine} />
                    <AccountMeta icon={countryCode ? <Flag code={countryCode} className="!w-5 !h-3.5 object-cover" /> : <Icon type="pros" className="w-4 h-4" />} text={countryCode ?? 'INT'} tagLine={summoner.tagLine} />
                    <AccountMeta
                        icon={
                            <div className="flex items-center gap-1">
                                <RoleIcon role={role} className="w-4 h-4" />
                                {countryCode && <Flag code={countryCode} className="!w-5 !h-3.5 object-cover" />}
                            </div>
                        }
                        text={countryCode ? `${role}/${countryCode}` : role}
                        tagLine={summoner.tagLine}
                    />
                </div>
            </div>
        </div>
    )
}

function AccountMeta({ icon, text, tagLine }: { icon: ReactNode; text: string; tagLine: string }) {
    return (
        <div className="flex min-h-6 items-center gap-2 border-r border-white/5 last:border-r-0 pr-2">
            <div className="flex-shrink-0">{icon}</div>
            <div className="flex gap-1 items-center">
                <span>{text}</span>
                <span className="font-medium">#{tagLine}</span>
            </div>
        </div>
    )
}

function PlayerStreamCard({ stream }: { stream: any }) {
    if (!stream) {
        return (
            <div className="rounded-[28px] border border-white/5 bg-pb-graymid p-6">
                <h2 className="text-lg font-bold">Stream</h2>
                <p className="mt-2 text-sm text-white/40">No live stream connected for this player right now.</p>
            </div>
        )
    }

    return (
        <div className="bg-pb-graymid rounded-[28px] flex flex-col overflow-hidden border border-white/5">
            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                    <span className="font-bold text-sm">Live on Twitch</span>
                    {stream.viewerCount > 0 && (
                        <span className="text-xs opacity-70">{stream.viewerCount} viewers</span>
                    )}
                </div>
                <a
                    href={`https://twitch.tv/${stream.username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs bg-pb-grayhover px-3 py-1.5 rounded-lg hover:bg-pb-graylight transition-colors font-semibold"
                >
                    Open Twitch
                </a>
            </div>
            <iframe
                src={`https://player.twitch.tv/?channel=${stream.username}&parent=${window.location.hostname}`}
                className="w-full aspect-video"
                allowFullScreen
            />
        </div>
    )
}
