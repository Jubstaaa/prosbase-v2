import type {
    EsportsEventTeam,
    EsportsPlayerLine,
    EsportsSide,
} from '@prosbase/shared/esports'

import { Link } from 'react-router'

import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { cn } from '@/lib/cn.ts'
import { formatNumber } from '@/lib/format.ts'
import { getPlayerImage } from '@/lib/images.ts'
import { getChampionIcon, itemIcon } from '@/lib/lol/ddragon.ts'

import { percent } from './esports.utils.ts'

interface EsportsPlayerNameProps {
    player: EsportsPlayerLine
}

interface EsportsSideTableProps {
    data: EsportsSide
    hasStats: boolean
    isLive: boolean
    side: 'blue' | 'red'
    team: EsportsEventTeam | undefined
}

export function EsportsSideTable({
    data,
    hasStats,
    isLive,
    side,
    team,
}: EsportsSideTableProps) {
    const isBlue = side === 'blue'

    return (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
            <div
                className={cn(
                    'flex items-center gap-3 border-b px-4 py-3 lg:px-5',
                    isBlue
                        ? 'border-pb-blue/10 bg-pb-blue/5'
                        : 'border-pb-red/10 bg-pb-red/5'
                )}>
                <span
                    className={cn(
                        'rounded-lg px-2.5 py-1 text-3xs font-black uppercase tracking-[0.2em]',
                        isBlue ? 'bg-pb-blue' : 'bg-pb-red'
                    )}>
                    {isBlue ? 'Blue' : 'Red'}
                </span>
                {team?.image && (
                    <img
                        alt=""
                        className="h-6 w-6 object-contain"
                        referrerPolicy="no-referrer"
                        src={team.image}
                    />
                )}
                <span className="truncate text-sm font-bold">
                    {team?.name ?? team?.code}
                </span>
                {hasStats && (
                    <span className="ml-auto text-xl font-black tabular-nums">
                        {data.kills}
                    </span>
                )}
            </div>

            {hasStats && (
                <div className="hidden grid-cols-[minmax(0,1fr)_5rem_3.5rem_3.5rem_11rem] gap-3 px-5 pt-3 text-3xs font-black uppercase tracking-[0.2em] text-white/50 lg:grid">
                    <span>Player</span>
                    <span className="text-center">KDA</span>
                    <span className="text-center">CS</span>
                    <span className="text-center">Gold</span>
                    <span>Items</span>
                </div>
            )}

            <div className="divide-y divide-white/5">
                {data.players.map(player => {
                    const health =
                        player.maxHp > 0
                            ? Math.min(100, (player.hp / player.maxHp) * 100)
                            : 0
                    const kp = percent(player.killParticipation)
                    const damage = percent(player.damageShare)
                    return (
                        <div
                            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_5rem_3.5rem_3.5rem_11rem] lg:px-5"
                            key={player.participantId}>
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="relative shrink-0">
                                    {player.champion ? (
                                        <img
                                            alt={player.champion}
                                            className="h-10 w-10 rounded-xl"
                                            src={getChampionIcon(
                                                `${player.champion}.png`
                                            )}
                                        />
                                    ) : (
                                        <span className="block h-10 w-10 rounded-xl bg-pb-graylight" />
                                    )}
                                    {hasStats && (
                                        <span className="absolute -bottom-1 -right-1 rounded-md bg-main px-1 text-3xs font-black tabular-nums">
                                            {player.level}
                                        </span>
                                    )}
                                </div>
                                <div className="flex min-w-0 flex-col gap-1">
                                    <div className="flex min-w-0 items-center gap-1.5 text-sm">
                                        <RoleIcon
                                            className="h-3.5 w-3.5 shrink-0 opacity-60"
                                            role={player.role}
                                        />
                                        <PlayerName player={player} />
                                    </div>
                                    {isLive && hasStats && player.maxHp > 0 ? (
                                        <div className="h-1 w-24 overflow-hidden rounded-full bg-pb-graylight">
                                            <div
                                                className={cn(
                                                    'h-full transition-[width] duration-700',
                                                    isBlue
                                                        ? 'bg-pb-blue'
                                                        : 'bg-pb-red'
                                                )}
                                                style={{ width: `${health}%` }}
                                            />
                                        </div>
                                    ) : (
                                        <span className="truncate text-2xs text-white/50">
                                            {player.champion}
                                            {kp && ` · KP ${kp}`}
                                            {damage && ` · DMG ${damage}`}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {hasStats && (
                                <>
                                    <span className="text-right text-sm font-black tabular-nums lg:text-center">
                                        {player.kills}
                                        <span className="text-white/50">/</span>
                                        <span className="text-red-400">
                                            {player.deaths}
                                        </span>
                                        <span className="text-white/50">/</span>
                                        {player.assists}
                                    </span>
                                    <span className="hidden text-center text-sm font-semibold tabular-nums text-white/70 lg:block">
                                        {player.cs}
                                    </span>
                                    <span className="hidden text-center text-sm font-semibold tabular-nums text-yellow-400/80 lg:block">
                                        {formatNumber(player.gold)}
                                    </span>
                                    <div className="col-span-2 flex items-center gap-1 lg:col-span-1">
                                        {player.items
                                            .slice(0, 7)
                                            .map((item, index) => (
                                                <img
                                                    alt=""
                                                    className="h-6 w-6 rounded-md"
                                                    key={`${item}-${index}`}
                                                    src={itemIcon(item)}
                                                />
                                            ))}
                                        <span className="ml-auto text-2xs font-semibold tabular-nums text-white/50 lg:hidden">
                                            {player.cs} CS ·{' '}
                                            {formatNumber(player.gold)}
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

function PlayerName({ player }: EsportsPlayerNameProps) {
    const content = (
        <>
            {player.photo && (
                <img
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-full object-cover object-top"
                    referrerPolicy="no-referrer"
                    src={getPlayerImage(player.photo)}
                />
            )}
            <span className="truncate">{player.name}</span>
        </>
    )
    return player.prosbaseSlug ? (
        <Link
            className="flex min-w-0 items-center gap-2 font-bold transition-colors hover:text-brand-500"
            to={`/player/${player.prosbaseSlug}`}>
            {content}
        </Link>
    ) : (
        <span className="flex min-w-0 items-center gap-2 font-bold">
            {content}
        </span>
    )
}
