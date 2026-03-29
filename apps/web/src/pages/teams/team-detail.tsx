import useEmblaCarousel from 'embla-carousel-react'
import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { getTeamLogo, getPlayerImage } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { Icon } from '@/components/icons.tsx'
import { SocialLinks } from '@/components/social-links.tsx'

const ROLE_ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
const CORE_ROLE_SET = new Set(ROLE_ORDER)

function sortByRole(players: any[]) {
    return [...players].sort((a, b) => {
        const aIdx = ROLE_ORDER.indexOf(a.role?.toUpperCase() ?? '')
        const bIdx = ROLE_ORDER.indexOf(b.role?.toUpperCase() ?? '')
        return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx)
    })
}

export function TeamDetailPage() {
    const { slug } = useParams()

    const { data: team, isLoading, isError } = useQuery({
        queryKey: ['team', slug],
        queryFn: () => api.team(slug!),
        enabled: !!slug,
    })

    const sortedPlayers = sortByRole(team?.players ?? [])
    const corePlayers = sortedPlayers.filter((player: any) => CORE_ROLE_SET.has(player.role?.toUpperCase?.() ?? ''))
    const staffPlayers = sortedPlayers.filter((player: any) => !CORE_ROLE_SET.has(player.role?.toUpperCase?.() ?? ''))
    const [badgeEmblaRef] = useEmblaCarousel({
        align: 'start',
        dragFree: true,
        containScroll: 'trimSnaps',
    })
    const [cardEmblaRef] = useEmblaCarousel({
        align: 'start',
        dragFree: true,
        containScroll: 'trimSnaps',
    })

    if (isLoading) return <Loading />
    if (isError || !team || team.error) return <ErrorMessage message="Team not found" />

    return (
        <div className="flex flex-col gap-8">
            {/* Header - matching old project's team/Header.js */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem] gap-6 items-center text-white w-full sm:bg-pb-graymid bg-none rounded-large overflow-hidden p-8">
                <div className="flex min-w-0 flex-col sm:flex-row gap-8">
                    {team.logo ? (
                        <img referrerPolicy="no-referrer"
                            className="z-10 h-auto w-32 object-contain"
                            src={getTeamLogo(team.logo)}
                            alt={`${team.name} Logo`}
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
                                {team.leagues?.length > 0 && (
                                    <>
                                        <span className="opacity-40 shrink-0">&mdash;</span>
                                        <span className="font-normal shrink-0">Playing in </span>
                                        <div
                                            className="w-full min-w-0 overflow-hidden cursor-grab touch-pan-x active:cursor-grabbing"
                                            ref={badgeEmblaRef}
                                        >
                                            <div className="flex gap-2 select-none">
                                                {team.leagues.map((league: any) => (
                                                    <Link
                                                        key={league.id}
                                                        to={`/leagues/${league.slug}`}
                                                        className="max-w-[220px] shrink-0 truncate rounded-full border border-white/8 bg-pb-graylight px-3 py-1 text-sm font-semibold text-white/75 transition-colors hover:border-white/15 hover:text-white"
                                                    >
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
                {team.leagues?.length > 0 && (
                    <div className="hidden sm:flex min-w-0 justify-start lg:justify-end">
                        <div
                            className="w-full max-w-[24rem] overflow-hidden cursor-grab touch-pan-x active:cursor-grabbing"
                            ref={cardEmblaRef}
                        >
                            <div className="flex gap-4 select-none">
                                {team.leagues.map((league: any) => (
                                    <Link
                                        key={league.id}
                                        to={`/leagues/${league.slug}`}
                                        className="flex h-28 w-28 shrink-0 flex-col items-center justify-center gap-3 rounded-2xl bg-pb-graylight p-4 xl:h-32 xl:w-32"
                                        title={league.name}
                                    >
                                        <Icon type="leagues" className="w-10 h-10 text-white/40" />
                                        <span className="max-w-full truncate text-center text-[11px] font-bold leading-tight text-white/70">
                                            {league.shortName || league.name}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Core Players */}
            {corePlayers.length > 0 && (
                <div className="flex flex-col gap-4">
                    <h2 className="text-lg font-bold px-2">Players</h2>
                    <div className="bg-pb-graymid rounded-2xl overflow-hidden">
                        {corePlayers.map((player: any) => (
                            <Link key={player.id} to={`/player/${player.slug}`}>
                                <div className="flex items-center gap-4 px-6 py-3 border-b border-pb-grayhover hover:bg-pb-grayhover transition-colors">
                                    <RoleIcon role={player.role} width={18} height={18} className="opacity-60" />
                                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#1a1a1a] shrink-0">
                                        <img referrerPolicy="no-referrer" src={getPlayerImage(player.photo)} className="w-full h-full object-cover" alt="" />
                                    </div>
                                    <div className="flex flex-col flex-1">
                                        <span className="text-sm font-bold">{player.rosterName}</span>
                                        <span className="text-xs opacity-60">{player.realName}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {player.nationalities?.map((code: string) => (
                                            <Flag key={code} code={code} className="w-5 h-3.5" />
                                        ))}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            )}

            {staffPlayers.length > 0 && (
                <div className="flex flex-col gap-4">
                    <h2 className="text-lg font-bold px-2">Staff & Other Roles</h2>
                    <div className="bg-pb-graymid rounded-2xl overflow-hidden">
                        {staffPlayers.map((player: any) => (
                            <Link key={player.id} to={`/player/${player.slug}`}>
                                <div className="flex items-center gap-4 px-6 py-3 border-b border-pb-grayhover hover:bg-pb-grayhover transition-colors">
                                    <RoleIcon role={player.role} width={18} height={18} className="opacity-60" />
                                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#1a1a1a] shrink-0">
                                        <img referrerPolicy="no-referrer" src={getPlayerImage(player.photo)} className="w-full h-full object-cover" alt="" />
                                    </div>
                                    <div className="flex flex-col flex-1">
                                        <span className="text-sm font-bold">{player.rosterName}</span>
                                        <span className="text-xs opacity-60">{player.realName}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {player.nationalities?.map((code: string) => (
                                            <Flag key={code} code={code} className="w-5 h-3.5" />
                                        ))}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
