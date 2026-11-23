import { Link } from 'react-router'
import { cn } from '@/lib/cn.ts'
import { winRate } from '@/lib/format.ts'
import { getPlayerImage, getRankImage, getTeamLogo, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import type { LeaderboardLeague, LeaderboardPlayer, LeaderboardRow as LeaderboardRowData, LeaderboardTeam } from '@prosbase/shared'

type LeaderboardRowEntry = Omit<LeaderboardRowData, 'peakedLp' | 'peakedRank'>

export function LeaderboardPlayerColumn({ player }: { player?: Omit<LeaderboardPlayer, 'team'> | null }) {
    if (!player) return null

    const flagCode = player.nationalities?.[0]?.code

    return (
        <Link to={`/player/${player.slug}`} className="flex items-center gap-2.5 min-w-0">
            <Flag code={flagCode} className="!w-6 !h-4 object-cover rounded flex-shrink-0" />
            <div className="w-9 h-9 relative flex-shrink-0">
                <img
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 object-cover object-top rounded-lg bg-[#151515]"
                    src={getPlayerImage(player.photo, SMALL_IMAGE_WIDTH)}
                    alt=""
                />
                {player.role && (
                    <RoleIcon
                        role={player.role.toLowerCase()}
                        className="absolute flex items-center justify-center w-3.5 h-3.5 -bottom-0.5 -right-0.5 bg-pb-graymid rounded-sm"
                    />
                )}
            </div>
            <span className="text-sm font-bold truncate">{player.rosterName}</span>
        </Link>
    )
}

export function LeaderboardRatingColumn({ summoner }: { summoner?: Pick<LeaderboardRowEntry, 'rank' | 'leaguePoints'> | null }) {
    if (!summoner) return null
    const rankLabel = summoner.rank ? String(summoner.rank).substring(0, 2).toUpperCase() : 'UN'

    return (
        <div className="flex items-center gap-2">
            <img referrerPolicy="no-referrer" className="object-cover w-7 h-7 flex-shrink-0" src={getRankImage(summoner.rank)} alt="" />
            <div className="flex items-center gap-1 text-[13px] font-bold whitespace-nowrap">
                <span className="text-[#65e2f3]">{rankLabel}</span>
                <span className="tabular-nums">{summoner.leaguePoints} LP</span>
            </div>
        </div>
    )
}

export function LeaderboardWRColumn({ summoner }: { summoner?: Pick<LeaderboardRowEntry, 'wins' | 'losses'> | null }) {
    if (!summoner) return null

    const wins = summoner.wins || 0
    const losses = summoner.losses || 0
    const total = wins + losses
    const wr = total > 0 ? (wins / total) * 100 : 0

    return (
        <div className="flex items-center gap-3 w-full">
            <div className="flex flex-col items-center gap-0.5 leading-none shrink-0">
                <span className="text-xs font-bold tabular-nums">{winRate(wins, losses, 1)}</span>
                <span className="text-3xs font-medium text-white/50 tabular-nums">{total} G</span>
            </div>
            <div className="hidden lg:flex flex-col gap-0.5 flex-1 min-w-0">
                <div className="w-full h-3.5 bg-pb-graydark rounded-sm overflow-hidden">
                    <div className="h-full bg-[#A7F205] rounded-sm transition-all" style={{ width: `${wr}%` }} />
                </div>
                <span className="text-3xs font-medium text-white/50 tabular-nums">
                    {wins}W {losses}L
                </span>
            </div>
        </div>
    )
}

export function LeaderboardTeamColumn({ team }: { team?: Pick<LeaderboardTeam, 'name' | 'logo' | 'slug'> | null }) {
    if (!team) return null

    return (
        <Link to={`/teams/${team.slug}`} title={team.name} className="flex-shrink-0">
            {team.logo && (
                <img
                    referrerPolicy="no-referrer"
                    className="object-contain w-8 h-8"
                    src={getTeamLogo(team.logo, SMALL_IMAGE_WIDTH)}
                    alt={team.name}
                />
            )}
        </Link>
    )
}

function LeaderboardLeagueColumn({ league }: { league?: LeaderboardLeague | null }) {
    if (!league) return null

    return (
        <Link
            to={`/leagues/${league.slug}`}
            title={league.name}
            className="text-xs font-bold text-white/60 truncate hover:text-white transition-colors"
        >
            {league.shortName || league.name}
        </Link>
    )
}

interface LeaderboardRowProps {
    row: LeaderboardRowEntry
    index?: number
    showTeam?: boolean
    showLeague?: boolean
    rankLabel?: string | number | null
    showStats?: boolean
}

// Every stats column is lg-only, so on a phone the row collapsed to just rank and
// name — no LP, win rate, region, team or league. This restores them as a compact
// second line under the name, without touching the desktop column layout.
function LeaderboardMobileMeta({
    row,
    showStats,
    showTeam,
    showLeague,
}: {
    row: LeaderboardRowEntry
    showStats: boolean
    showTeam: boolean
    showLeague: boolean
}) {
    const wins = row.wins || 0
    const losses = row.losses || 0
    const total = wins + losses
    const league = row.player?.team?.leagues?.[0]

    const parts: string[] = []
    if (showStats && row.region?.code) parts.push(row.region.code)
    if (showStats && total > 0) parts.push(`${winRate(wins, losses, 1)} · ${total}G`)
    if (showTeam && row.player?.team?.name) parts.push(row.player.team.name)
    if (showLeague && league) parts.push(league.shortName || league.name)

    if (parts.length === 0) return null

    return (
        <div className="flex lg:hidden items-center gap-1.5 pl-[60px] pr-4 pb-2 text-2xs font-medium text-white/50">
            <span className="truncate">{parts.join(' · ')}</span>
        </div>
    )
}

export function LeaderboardRow({ row, index = 0, showTeam = true, showLeague = false, rankLabel, showStats = true }: LeaderboardRowProps) {
    return (
        <div
            className={cn(
                'flex flex-col lg:flex-row lg:items-center min-h-[52px] transition-colors hover:bg-white/[0.02]',
                index % 2 !== 0 && 'bg-white/[0.02]',
            )}
        >
            <div className="flex items-center min-w-0 flex-1 py-1.5 lg:py-0">
                <div className="w-[60px] shrink-0 px-4">
                    <span className="flex items-center justify-center text-sm font-bold text-white/70 tabular-nums">
                        {rankLabel ?? index + 1}
                    </span>
                </div>
                <div className="min-w-0 flex-1 px-4">
                    <LeaderboardPlayerColumn player={row.player} />
                </div>
                {showStats && row.leaguePoints != null && (
                    <div className="shrink-0 pr-4 text-[13px] font-bold tabular-nums lg:hidden">{row.leaguePoints} LP</div>
                )}
            </div>

            <LeaderboardMobileMeta row={row} showStats={showStats} showTeam={showTeam} showLeague={showLeague} />

            {showStats && (
                <>
                    <div className="w-[80px] shrink-0 hidden lg:flex px-4 items-center">
                        {row.region?.code ? (
                            <RegionIcon region={row.region.code} className="h-6 w-6" />
                        ) : (
                            <span className="text-xs font-bold text-white/60">-</span>
                        )}
                    </div>
                    <div className="w-[150px] shrink-0 hidden lg:flex px-4">
                        <LeaderboardRatingColumn summoner={row} />
                    </div>
                    <div className="w-[150px] shrink-0 hidden lg:flex px-4">
                        <LeaderboardWRColumn summoner={row} />
                    </div>
                </>
            )}
            {showTeam && (
                <div className="w-[60px] shrink-0 hidden lg:flex px-4">
                    <LeaderboardTeamColumn team={row.player?.team} />
                </div>
            )}
            {showLeague && (
                <div className="w-[110px] shrink-0 hidden lg:flex px-4 min-w-0">
                    <LeaderboardLeagueColumn league={row.player?.team?.leagues?.[0]} />
                </div>
            )}
        </div>
    )
}
