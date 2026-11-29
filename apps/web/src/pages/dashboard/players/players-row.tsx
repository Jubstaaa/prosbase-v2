import { ExternalLink, GitMerge, Pencil, Trash2, Venus } from 'lucide-react'

import type { ManualPlayer } from '@/pages/dashboard/players/players.types.ts'

import { dashboardInsetCardClass } from '@/features/dashboard/dashboard-ui.tsx'
import { getPlayerImage } from '@/lib/images.ts'

interface PlayerRowProps {
    index: number
    onDelete: (player: ManualPlayer) => void
    onEdit: (player: ManualPlayer) => void
    onMerge: (player: ManualPlayer) => void
    onToggleWomenLeague: (player: ManualPlayer) => void
    player: ManualPlayer
}

export function PlayerRow({
    index,
    onDelete,
    onEdit,
    onMerge,
    onToggleWomenLeague,
    player,
}: PlayerRowProps) {
    return (
        <div
            className={`flex items-center gap-4 border-b border-white/5 px-4 py-3 last:border-b-0 ${index % 2 ? 'bg-white/[0.02]' : ''}`}>
            <img
                alt={player.rosterName ?? ''}
                className="h-12 w-12 rounded-xl object-cover"
                referrerPolicy="no-referrer"
                src={getPlayerImage(player.photo)}
            />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-white">
                        {player.rosterName}
                    </span>
                    <span className="rounded-md bg-brand-500/15 px-2 py-1 text-3xs font-black uppercase tracking-[0.14em] text-brand-500">
                        {player.source === 'manual' ? 'manual' : 'leaguepedia'}
                    </span>
                </div>
                <div className="truncate text-xs text-white/45">
                    {player.realName || 'No real name'} • {player.slug}
                    {player.team ? ` • ${player.team.name}` : ''}
                </div>
                <div className="truncate text-xs text-white/35">
                    {player.summoners.length} summoner
                    {player.summoners.length === 1 ? '' : 's'}
                    {player.nationalities.length > 0
                        ? ` • ${player.nationalities.map(entry => entry.countryCode).join(', ')}`
                        : ''}
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                <button
                    aria-pressed={!!player.womenLeague}
                    className={
                        player.womenLeague
                            ? 'inline-flex h-10 items-center gap-2 rounded-xl border border-brand-500/20 bg-brand-500/10 px-3 text-sm font-semibold text-brand-500 transition-colors hover:bg-brand-500/15'
                            : `inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/40 transition-colors hover:text-white ${dashboardInsetCardClass}`
                    }
                    onClick={() => {
                        onToggleWomenLeague(player)
                    }}
                    title="Women's league player"
                    type="button">
                    <Venus className="h-4 w-4" />
                    Women
                </button>
                {player.source === 'manual' ? (
                    <>
                        <button
                            className={`inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white ${dashboardInsetCardClass}`}
                            onClick={() => {
                                onEdit(player)
                            }}
                            type="button">
                            <Pencil className="h-4 w-4" />
                            Edit
                        </button>
                        <button
                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-500/20 bg-brand-500/10 px-3 text-sm font-semibold text-brand-500 transition-colors hover:bg-brand-500/15"
                            onClick={() => {
                                onMerge(player)
                            }}
                            type="button">
                            <GitMerge className="h-4 w-4" />
                            Merge
                        </button>
                        <button
                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/15"
                            onClick={() => {
                                onDelete(player)
                            }}
                            type="button">
                            <Trash2 className="h-4 w-4" />
                            Delete
                        </button>
                    </>
                ) : (
                    <a
                        className={`inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white ${dashboardInsetCardClass}`}
                        href={`/player/${player.slug}`}
                        rel="noopener noreferrer"
                        target="_blank">
                        <ExternalLink className="h-4 w-4" />
                        Open
                    </a>
                )}
            </div>
        </div>
    )
}
