import type {
    EsportsEventPlayer,
    EsportsGameEvent,
} from '@prosbase/shared/esports'

import { Flame, Skull, Swords } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Icon } from '@/components/icons/icon.tsx'
import { DragonIcon } from '@/features/esports/esports-dragon-icon.tsx'
import { eventHeadline } from '@/features/esports/esports.utils.ts'
import { cn } from '@/lib/cn.ts'
import { formatDuration } from '@/lib/format.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

interface EsportsEventIconProps {
    event: EsportsGameEvent
}

interface EsportsEventLogProps {
    blueCode: string
    events: EsportsGameEvent[]
    redCode: string
}

interface EsportsEventPlayersProps {
    className: string
    players: EsportsEventPlayer[]
}

const SIDE_TEXT = { blue: 'text-blue-300', red: 'text-red-300' }
const SIDE_BAR = { blue: 'bg-pb-blue', red: 'bg-pb-red' }

export function EsportsEventLog({
    blueCode,
    events,
    redCode,
}: EsportsEventLogProps) {
    const listRef = useRef<HTMLOListElement>(null)

    useEffect(() => {
        const list = listRef.current
        if (list) list.scrollTop = list.scrollHeight
    }, [events.length])

    if (events.length === 0) return null

    return (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
            <div className="border-b border-white/5 px-4 py-3 text-3xs font-black uppercase tracking-[0.2em] text-white/50 lg:px-5">
                Game log
            </div>
            <ol
                className="max-h-96 divide-y divide-white/5 overflow-y-auto"
                ref={listRef}>
                {events.map(event => {
                    const otherSide = event.side === 'blue' ? 'red' : 'blue'
                    const isHighlight =
                        event.type === 'multikill' ||
                        event.type === 'ace' ||
                        event.type === 'baron' ||
                        event.isFirstBlood
                    return (
                        <li
                            className={cn(
                                'flex items-center gap-3 px-4 py-2.5 text-sm lg:px-5',
                                isHighlight && 'bg-white/[0.03]'
                            )}
                            key={event.id}>
                            <span
                                className={cn(
                                    'h-6 w-1 shrink-0 rounded-full',
                                    SIDE_BAR[event.side]
                                )}
                            />
                            <span className="w-11 shrink-0 text-xs font-bold tabular-nums text-white/50">
                                {formatDuration(event.gameSeconds)}
                            </span>
                            <span className="flex w-5 shrink-0 justify-center">
                                <EventIcon event={event} />
                            </span>
                            {event.type === 'kill' && event.victims?.length ? (
                                <span className="flex min-w-0 flex-wrap items-center gap-2 font-semibold">
                                    {event.isFirstBlood && (
                                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-3xs font-black uppercase tracking-wider">
                                            First blood
                                        </span>
                                    )}
                                    <Players
                                        className={SIDE_TEXT[event.side]}
                                        players={event.killers ?? []}
                                    />
                                    <span className="text-white/50">⚔️</span>
                                    <Players
                                        className={SIDE_TEXT[otherSide]}
                                        players={event.victims}
                                    />
                                </span>
                            ) : (
                                <span
                                    className={cn(
                                        'min-w-0 font-semibold',
                                        isHighlight
                                            ? 'font-black text-white'
                                            : 'text-white/80'
                                    )}>
                                    {eventHeadline(
                                        event,
                                        event.side === 'blue'
                                            ? blueCode
                                            : redCode
                                    )}
                                </span>
                            )}
                        </li>
                    )
                })}
            </ol>
        </div>
    )
}

function EventIcon({ event }: EsportsEventIconProps) {
    const className = cn('h-4 w-4', SIDE_TEXT[event.side])
    if (event.type === 'kill') return <Swords className={className} />
    if (event.type === 'multikill') return <Flame className={className} />
    if (event.type === 'ace') return <Skull className={className} />
    if (event.type === 'dragon')
        return (
            <DragonIcon
                className="h-5 w-5 bg-transparent"
                dragon={event.dragon ?? ''}
            />
        )
    return <Icon className={className} type={event.type} />
}

function Players({ className, players }: EsportsEventPlayersProps) {
    const ddragon = useDdragon()
    return (
        <span
            className={cn(
                'flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1',
                className
            )}>
            {players.map(player => (
                <span className="flex items-center gap-1.5" key={player.name}>
                    {player.champion && (
                        <img
                            alt={player.champion}
                            className="h-5 w-5 rounded"
                            loading="lazy"
                            src={ddragon.champion(`${player.champion}.png`)}
                        />
                    )}
                    {player.name}
                </span>
            ))}
        </span>
    )
}
