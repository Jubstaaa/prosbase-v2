import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { sortBy } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { cn, getPlayerImage, getTeamLogo, formatRank, getRankImage } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { Icon, SocialIcon } from '@/components/icons.tsx'

export function PlayerPage() {
    const { slug } = useParams()
    const { data: player, isLoading, isError } = useQuery({
        queryKey: ['player', slug],
        queryFn: () => api.player(slug!),
        enabled: !!slug,
    })

    if (isLoading) return <Loading />
    if (isError || !player) return <ErrorMessage />

    return (
        <div className="flex flex-col gap-6">
            <PlayerHeader player={player} />
            <div className="grid grid-cols-12 gap-6">
                {player.summoners?.length > 0 && (
                    <PlayerOverview player={player} />
                )}
                {player.stream && (
                    <PlayerStream stream={player.stream} username={player.stream.username} />
                )}
            </div>
        </div>
    )
}

function PlayerHeader({ player }: { player: any }) {
    const handleCopy = () => {
        navigator.clipboard.writeText(`prosbase.com/${player.slug}`)
    }

    return (
        <div className="grid grid-cols-12 gap-6 items-center text-white w-full bg-pb-graymid rounded-large overflow-hidden pr-0 lg:pr-8">
            <div className="flex flex-col sm:flex-row col-span-12 lg:col-span-8 gap-3">
                <div className="relative w-auto h-56 before:absolute before:w-full before:h-1/4 before:left-0 before:bottom-0 before:bg-gradient-to-t before:from-[#1D1D1D] before:to-transparent before:content-['']">
                    <img
                        className="z-10 w-full h-full object-contain"
                        src={getPlayerImage(player.photo)}
                        alt={`${player.rosterName} Profile Photo`}
                    />
                </div>

                <div className="flex flex-col justify-center gap-4 items-start">
                    <div className="flex gap-1 items-center text-xs text-pb-white/80 font-semibold">
                        League of Legends
                    </div>
                    <div className="flex flex-col items-start gap-2">
                        <div className="flex items-center justify-center gap-2 text-lg lg:text-2xl font-bold">
                            {player.nationalities?.map((n: any) => (
                                <Flag key={n.code} code={n.code} className="!w-8 !h-5" />
                            ))}
                            {player.rosterName}
                            <RoleIcon role={player.role} width={18} height={18} />
                            <button
                                onClick={handleCopy}
                                className="flex items-center bg-white/5 border border-white/5 h-7 w-7 rounded justify-center cursor-pointer hover:bg-white/10 transition-colors"
                                title="Share Profile"
                            >
                                <Icon type="search" className="w-3 h-3 opacity-50" />
                            </button>
                        </div>
                        <span className="text-sm opacity-80 font-semibold">
                            {player.realName}
                        </span>
                        {player.team && (
                            <div className="flex lg:hidden items-center gap-1">
                                {player.team.logo && (
                                    <img
                                        src={getTeamLogo(player.team.logo)}
                                        alt={`${player.team.name} Team Logo`}
                                        className="w-[18px] h-[18px] object-contain"
                                    />
                                )}
                                <span className="text-sm font-semibold opacity-80">
                                    Playing for {player.team.name}
                                </span>
                            </div>
                        )}

                        {player.socialLinks?.length > 0 && (
                            <div className="flex px-3 py-2 items-center gap-3 rounded-lg bg-pb-graylight">
                                {player.socialLinks.map((link: any) => (
                                    <SocialIcon
                                        key={link.id}
                                        platform={link.platform}
                                        link={link.link}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="flex flex-col items-start gap-1 text-xs opacity-80">
                        {player.birthdate && (
                            <p className="font-bold">
                                {new Date(player.birthdate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                                {' '}({Math.floor((Date.now() - new Date(player.birthdate).getTime()) / 31557600000)} Years)
                            </p>
                        )}
                    </div>
                </div>
            </div>
            {player.team ? (
                <div className="hidden gap-6 sm:flex lg:col-span-4 justify-end py-8">
                    {player.leagues?.[0] && (
                        <Link
                            to={`/leagues/${player.leagues[0].slug}`}
                            className="flex px-8 py-5 flex-col items-center justify-between gap-4 rounded-2xl bg-pb-graylight aspect-square w-1/2"
                        >
                            <div className="w-16 h-16 flex items-center justify-center bg-white/5 rounded-2xl flex-shrink-0">
                                <Icon type="leagues" className="w-8 h-8 text-white/40" />
                            </div>
                            <div className="flex flex-col items-center gap-0.5">
                                <span className="text-[#b9b9b9] text-[11px] font-medium">
                                    PLAYING IN
                                </span>
                                <span className="text-[13px] font-bold">
                                    {player.leagues[0].name}
                                </span>
                            </div>
                        </Link>
                    )}
                    <Link
                        to={`/teams/${player.team.slug}`}
                        className="flex px-8 py-5 flex-col items-center justify-between gap-4 rounded-2xl bg-pb-graylight aspect-square w-1/2"
                    >
                        {player.team.logo && (
                            <img
                                src={getTeamLogo(player.team.logo)}
                                alt={`${player.team.name} Team Logo`}
                                className="w-20 h-20 object-contain object-center"
                            />
                        )}
                        <div className="flex flex-col items-center gap-0.5">
                            <span className="text-[#b9b9b9] text-[11px] font-medium">
                                PLAYING IN
                            </span>
                            <span className="text-[13px] font-bold">
                                {player.team.name}
                            </span>
                        </div>
                    </Link>
                </div>
            ) : null}
        </div>
    )
}

function PlayerOverview({ player }: { player: any }) {
    const sorted = sortBy(player.summoners, 'leaguePoints').reverse()
    if (sorted.length === 0) return null

    return (
        <div className="col-span-12 lg:col-span-7 flex flex-col gap-4">
            {sorted.map((s: any) => {
                const wins = s.wins ?? 0
                const losses = s.losses ?? 0
                const total = wins + losses
                const wr = total > 0 ? ((wins / total) * 100).toFixed(1) : '0'

                return (
                    <div key={s.id} className="bg-pb-graymid rounded-xl overflow-hidden">
                        <div className="flex items-center gap-4 p-4">
                            <img
                                src={getRankImage(s.rank)}
                                className="w-16 h-16 object-contain flex-shrink-0"
                                alt=""
                            />
                            <div className="flex flex-col gap-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm truncate">
                                        {s.gameName}#{s.tagLine}
                                    </span>
                                    <span className="text-[10px] font-bold text-brand-500 flex-shrink-0">
                                        {s.region?.code}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 text-xs">
                                    <span className="font-bold text-[#65e2f3]">
                                        {formatRank(s.rank)}
                                    </span>
                                    <span className="font-bold">{s.leaguePoints} LP</span>
                                </div>
                                <div className="flex items-center gap-3 text-[11px]">
                                    <span className="opacity-60">{total} Games</span>
                                    <span className="text-pb-green font-semibold">{wins}W</span>
                                    <span className="text-pb-red font-semibold">{losses}L</span>
                                    <span className="font-bold">{wr}% WR</span>
                                </div>
                            </div>
                            <div className="ml-auto flex-shrink-0">
                                <div className="w-20 h-2 bg-pb-graydark rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-[#A7F205] rounded-full"
                                        style={{ width: `${wr}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

function PlayerStream({ stream, username }: { stream: any; username: string }) {
    return (
        <div className="col-span-12 lg:col-span-5 bg-pb-graymid rounded-large flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                    <span className="font-bold text-sm">Live on Twitch</span>
                    {stream.viewerCount > 0 && (
                        <span className="text-xs opacity-70">{stream.viewerCount} viewers</span>
                    )}
                </div>
                <a
                    href={`https://twitch.tv/${username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs bg-pb-grayhover px-3 py-1.5 rounded-lg hover:bg-pb-graylight transition-colors font-semibold"
                >
                    Open Twitch
                </a>
            </div>
            <a href={`https://twitch.tv/${username}`} target="_blank" rel="noopener noreferrer" className="relative block">
                <img
                    src={`https://static-cdn.jtvnw.net/previews-ttv/live_user_${username}-640x360.jpg`}
                    className="w-full aspect-video object-cover"
                    alt="Stream Preview"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/10 transition-colors">
                    <div className="w-12 h-12 rounded-full bg-[#9146FF] flex items-center justify-center">
                        <svg viewBox="0 0 24 24" className="w-6 h-6 text-white fill-current ml-0.5"><polygon points="8,5 19,12 8,19" /></svg>
                    </div>
                </div>
            </a>
        </div>
    )
}
