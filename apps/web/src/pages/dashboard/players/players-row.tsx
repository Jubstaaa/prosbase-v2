import { ExternalLink, GitMerge, Pencil, Trash2, Venus } from 'lucide-react'
import { getPlayerImage } from '@/lib/images.ts'
import { dashboardInsetCardClass } from '@/components/dashboard-ui.tsx'
import type { ManualPlayer } from '@/pages/dashboard/players/players.types.ts'

interface PlayerRowProps {
    player: ManualPlayer
    index: number
    onToggleWomenLeague: (player: ManualPlayer) => void
    onEdit: (player: ManualPlayer) => void
    onMerge: (player: ManualPlayer) => void
    onDelete: (player: ManualPlayer) => void
}

export function PlayerRow({ player, index, onToggleWomenLeague, onEdit, onMerge, onDelete }: PlayerRowProps) {
    return (
        <div className={`flex items-center gap-4 border-b border-white/5 px-4 py-3 last:border-b-0 ${index % 2 ? 'bg-white/[0.02]' : ''}`}>
            <img
                referrerPolicy="no-referrer"
                src={getPlayerImage(player.photo)}
                alt={player.rosterName ?? ''}
                className="h-12 w-12 rounded-xl object-cover"
            />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-white">{player.rosterName}</span>
                    <span className="rounded-md bg-brand-500/15 px-2 py-1 text-3xs font-black uppercase tracking-[0.14em] text-brand-500">
                        {player.source === 'manual' ? 'manual' : 'leaguepedia'}
                    </span>
                </div>
                <div className="truncate text-xs text-white/45">
                    {player.realName || 'No real name'} • {player.slug}
                    {player.team ? ` • ${player.team.name}` : ''}
                </div>
                <div className="truncate text-xs text-white/35">
                    {player.summoners.length} summoner{player.summoners.length === 1 ? '' : 's'}
                    {player.nationalities.length > 0 ? ` • ${player.nationalities.map((entry) => entry.countryCode).join(', ')}` : ''}
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                <button
                    type="button"
                    aria-pressed={!!player.womenLeague}
                    title="Women's league player"
                    onClick={() => onToggleWomenLeague(player)}
                    className={
                        player.womenLeague
                            ? 'inline-flex h-10 items-center gap-2 rounded-xl border border-brand-500/20 bg-brand-500/10 px-3 text-sm font-semibold text-brand-500 transition-colors hover:bg-brand-500/15'
                            : `inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/40 transition-colors hover:text-white ${dashboardInsetCardClass}`
                    }
                >
                    <Venus className="h-4 w-4" />
                    Women
                </button>
                {player.source === 'manual' ? (
                    <>
                        <button
                            type="button"
                            onClick={() => onEdit(player)}
                            className={`inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white ${dashboardInsetCardClass}`}
                        >
                            <Pencil className="h-4 w-4" />
                            Edit
                        </button>
                        <button
                            type="button"
                            onClick={() => onMerge(player)}
                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-500/20 bg-brand-500/10 px-3 text-sm font-semibold text-brand-500 transition-colors hover:bg-brand-500/15"
                        >
                            <GitMerge className="h-4 w-4" />
                            Merge
                        </button>
                        <button
                            type="button"
                            onClick={() => onDelete(player)}
                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/15"
                        >
                            <Trash2 className="h-4 w-4" />
                            Delete
                        </button>
                    </>
                ) : (
                    <a
                        href={`/player/${player.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white ${dashboardInsetCardClass}`}
                    >
                        <ExternalLink className="h-4 w-4" />
                        Open
                    </a>
                )}
            </div>
        </div>
    )
}
