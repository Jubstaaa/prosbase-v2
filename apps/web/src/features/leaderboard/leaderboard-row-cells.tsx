import type {
    LeaderboardLeague,
    LeaderboardPlayer,
    LeaderboardRow as LeaderboardRowData,
    LeaderboardTeam,
} from '@prosbase/shared/player'

import { Link } from 'react-router'

import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { RegionIcon } from '@/components/lol/region-icon.tsx'
import { Flag } from '@/components/shared/flag.tsx'
import { cn } from '@/lib/cn.ts'
import { winRate } from '@/lib/format.ts'
import { getPlayerImage, getRankImage, getTeamLogo } from '@/lib/images.ts'

type LeaderboardRowEntry = Omit<LeaderboardRowData, 'peakedLp' | 'peakedRank'>

interface LeaderboardRowProps {
    index?: number
    rankLabel?: null | number | string
    row: LeaderboardRowEntry
    showLeague?: boolean
    showStats?: boolean
    showTeam?: boolean
}

export function LeaderboardPlayerColumn({
    player,
}: {
    player?: null | Omit<LeaderboardPlayer, 'team'>
}) {
    if (!player) return null

    const flagCode = player.nationalities[0]?.code

    return (
        <Link
            className="flex items-center gap-2.5 min-w-0"
            to={`/player/${player.slug}`}>
            <Flag
                className="!w-6 !h-4 object-cover rounded flex-shrink-0"
                code={flagCode}
            />
            <div className="w-9 h-9 relative flex-shrink-0">
                <img
                    alt=""
                    className="w-9 h-9 object-cover object-top rounded-lg bg-[#151515]"
                    referrerPolicy="no-referrer"
                    src={getPlayerImage(player.photo)}
                />
                {player.role && (
                    <RoleIcon
                        className="absolute flex items-center justify-center w-3.5 h-3.5 -bottom-0.5 -right-0.5 bg-pb-graymid rounded-sm"
                        role={player.role.toLowerCase()}
                    />
                )}
            </div>
            <span className="text-sm font-bold truncate">
                {player.rosterName}
            </span>
        </Link>
    )
}

export function LeaderboardRatingColumn({
    summoner,
}: {
    summoner?: null | Pick<LeaderboardRowEntry, 'leaguePoints' | 'rank'>
}) {
    if (!summoner) return null
    const rankLabel = summoner.rank
        ? summoner.rank.slice(0, 2).toUpperCase()
        : 'UN'

    return (
        <div className="flex items-center gap-2">
            <img
                alt=""
                className="object-cover w-7 h-7 flex-shrink-0"
                referrerPolicy="no-referrer"
                src={getRankImage(summoner.rank)}
            />
            <div className="flex items-center gap-1 text-[13px] font-bold whitespace-nowrap">
                <span className="text-[#65e2f3]">{rankLabel}</span>
                <span className="tabular-nums">{summoner.leaguePoints} LP</span>
            </div>
        </div>
    )
}

export function LeaderboardRow({
    index = 0,
    rankLabel,
    row,
    showLeague = false,
    showStats = true,
    showTeam = true,
}: LeaderboardRowProps) {
    return (
        <div
            className={cn(
                'flex flex-col lg:flex-row lg:items-center min-h-[52px] transition-colors hover:bg-white/[0.02]',
                index % 2 !== 0 && 'bg-white/[0.02]'
            )}>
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
                    <div className="shrink-0 pr-4 text-[13px] font-bold tabular-nums lg:hidden">
                        {row.leaguePoints} LP
                    </div>
                )}
            </div>

            <LeaderboardMobileMeta
                row={row}
                showLeague={showLeague}
                showStats={showStats}
                showTeam={showTeam}
            />

            {showStats && (
                <>
                    <div className="w-[80px] shrink-0 hidden lg:flex px-4 items-center">
                        {row.region.code ? (
                            <RegionIcon
                                className="h-6 w-6"
                                region={row.region.code}
                            />
                        ) : (
                            <span className="text-xs font-bold text-white/60">
                                -
                            </span>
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
                    <LeaderboardTeamColumn team={row.player.team} />
                </div>
            )}
            {showLeague && (
                <div className="w-[110px] shrink-0 hidden lg:flex px-4 min-w-0">
                    <LeaderboardLeagueColumn
                        league={row.player.team?.leagues[0]}
                    />
                </div>
            )}
        </div>
    )
}

export function LeaderboardTeamColumn({
    team,
}: {
    team?: null | Pick<LeaderboardTeam, 'logo' | 'name' | 'slug'>
}) {
    if (!team) return null

    return (
        <Link
            className="flex-shrink-0"
            title={team.name}
            to={`/teams/${team.slug}`}>
            {team.logo && (
                <img
                    alt={team.name}
                    className="object-contain w-8 h-8"
                    referrerPolicy="no-referrer"
                    src={getTeamLogo(team.logo)}
                />
            )}
        </Link>
    )
}

export function LeaderboardWRColumn({
    summoner,
}: {
    summoner?: null | Pick<LeaderboardRowEntry, 'losses' | 'wins'>
}) {
    if (!summoner) return null

    const wins = summoner.wins ?? 0
    const losses = summoner.losses ?? 0
    const total = wins + losses
    const wr = total > 0 ? (wins / total) * 100 : 0

    return (
        <div className="flex items-center gap-3 w-full">
            <div className="flex flex-col items-center gap-0.5 leading-none shrink-0">
                <span className="text-xs font-bold tabular-nums">
                    {winRate(wins, losses, 1)}
                </span>
                <span className="text-3xs font-medium text-white/50 tabular-nums">
                    {total} G
                </span>
            </div>
            <div className="hidden lg:flex flex-col gap-0.5 flex-1 min-w-0">
                <div className="w-full h-3.5 bg-pb-graydark rounded-sm overflow-hidden">
                    <div
                        className="h-full bg-[#A7F205] rounded-sm transition-all"
                        style={{ width: `${wr}%` }}
                    />
                </div>
                <span className="text-3xs font-medium text-white/50 tabular-nums">
                    {wins}W {losses}L
                </span>
            </div>
        </div>
    )
}

function LeaderboardLeagueColumn({
    league,
}: {
    league?: LeaderboardLeague | null | undefined
}) {
    if (!league) return null

    return (
        <Link
            className="text-xs font-bold text-white/60 truncate hover:text-white transition-colors"
            title={league.name}
            to={`/leagues/${league.slug}`}>
            {league.shortName || league.name}
        </Link>
    )
}

function LeaderboardMobileMeta({
    row,
    showLeague,
    showStats,
    showTeam,
}: {
    row: LeaderboardRowEntry
    showLeague: boolean
    showStats: boolean
    showTeam: boolean
}) {
    const wins = row.wins ?? 0
    const losses = row.losses ?? 0
    const total = wins + losses
    const league = row.player.team?.leagues[0]

    const parts: string[] = []
    if (showStats && row.region.code) parts.push(row.region.code)
    if (showStats && total > 0)
        parts.push(`${winRate(wins, losses, 1)} · ${total}G`)
    if (showTeam && row.player.team?.name) parts.push(row.player.team.name)
    if (showLeague && league) parts.push(league.shortName || league.name)

    if (parts.length === 0) return null

    return (
        <div className="flex lg:hidden items-center gap-1.5 pl-[60px] pr-4 pb-2 text-2xs font-medium text-white/50">
            <span className="truncate">{parts.join(' · ')}</span>
        </div>
    )
}
