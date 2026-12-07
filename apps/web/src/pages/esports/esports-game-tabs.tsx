import type { EsportsGame } from '@prosbase/shared/esports'

import { LivePulse } from '@/components/shared/live-pulse.tsx'
import { cn } from '@/lib/cn.ts'

interface EsportsGameTabsProps {
    games: EsportsGame[]
    onSelect: (gameId: string) => void
    selectedId: null | string
}

export function EsportsGameTabs({
    games,
    onSelect,
    selectedId,
}: EsportsGameTabsProps) {
    if (games.length < 2) return null

    return (
        <div className="flex w-full gap-1 overflow-x-auto rounded-xl bg-pb-graymid p-1 [scrollbar-width:none] lg:w-fit">
            {games.map(game => {
                const isPending = game.state === 'unstarted'
                return (
                    <button
                        aria-pressed={selectedId === game.id}
                        className={cn(
                            'flex h-10 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors',
                            selectedId === game.id
                                ? 'bg-pb-graylight text-white'
                                : 'text-white/50 hover:text-white',
                            isPending &&
                                'cursor-not-allowed text-white/15 hover:text-white/15'
                        )}
                        disabled={isPending}
                        key={game.id}
                        onClick={() => {
                            onSelect(game.id)
                        }}
                        type="button">
                        {game.state === 'inProgress' && (
                            <LivePulse className="h-3 w-3" />
                        )}
                        Game {game.number}
                    </button>
                )
            })}
        </div>
    )
}
