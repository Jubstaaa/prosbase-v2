import type { AdminApiResult } from '@/lib/admin-api.ts'

import { Button } from '@/components/ui/button.tsx'
import { getPlayerImage } from '@/lib/images.ts'
import { RatingCell } from '@/pages/dashboard/assign/rating-cell.tsx'

export type Summoner = AdminApiResult<'getSummoners'>['data'][number]

interface SummonerRowProps {
    index: number
    onAssign: (summoner: Summoner) => void
    onDelete: (summoner: Summoner) => void
    onUnassign: (summoner: Summoner) => void
    summoner: Summoner
}

export function SummonerRow({
    index,
    onAssign,
    onDelete,
    onUnassign,
    summoner,
}: SummonerRowProps) {
    return (
        <div
            className={`grid min-h-[58px] grid-cols-[minmax(0,1.6fr)_100px_180px_minmax(0,1.1fr)_260px] items-center border-b border-white/5 px-4 last:border-0 ${index % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}>
            <div className="min-w-0 py-2.5">
                <span className="text-sm font-bold">{summoner.gameName}</span>
                <span className="text-sm text-white/40">
                    #{summoner.tagLine}
                </span>
            </div>
            <div className="px-4 py-2.5 text-xs font-bold text-white/60">
                {summoner.region}
            </div>
            <div className="px-4 py-2.5">
                {summoner.rank ? (
                    <RatingCell
                        leaguePoints={summoner.leaguePoints ?? 0}
                        rank={summoner.rank}
                    />
                ) : (
                    <span className="text-sm text-white/40">Unranked</span>
                )}
            </div>
            <div className="min-w-0 px-4 py-2.5">
                {summoner.player ? (
                    <div className="flex items-center gap-2">
                        <img
                            alt={summoner.player.rosterName ?? undefined}
                            className="h-7 w-7 rounded-md object-cover"
                            referrerPolicy="no-referrer"
                            src={getPlayerImage(summoner.player.photo)}
                        />
                        <span className="truncate text-sm font-bold text-brand-500">
                            {summoner.player.rosterName}
                        </span>
                    </div>
                ) : (
                    <span className="text-white/30">&mdash;</span>
                )}
            </div>
            <div className="flex gap-2 px-4 py-2.5">
                <Button
                    className="h-9 rounded-xl bg-brand-500/15 px-3 text-xs font-bold text-brand-500"
                    onClick={() => {
                        onAssign(summoner)
                    }}
                    size="sm"
                    type="button">
                    {summoner.player ? 'Reassign' : 'Assign'}
                </Button>
                {summoner.player ? (
                    <Button
                        className="h-9 rounded-xl bg-red-500/15 px-3 text-xs font-bold text-red-400"
                        onClick={() => {
                            onUnassign(summoner)
                        }}
                        size="sm"
                        type="button">
                        Unassign
                    </Button>
                ) : null}
                <Button
                    className="h-9 rounded-xl bg-white/10 px-3 text-xs font-bold text-white/75"
                    onClick={() => {
                        onDelete(summoner)
                    }}
                    size="sm"
                    type="button">
                    Delete
                </Button>
            </div>
        </div>
    )
}
