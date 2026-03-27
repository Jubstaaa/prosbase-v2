import { Link } from 'react-router-dom'
import { Flag } from './flag.tsx'
import { cn, getPlayerImage } from '@/lib/utils.ts'

interface PlayerCellProps {
    player: {
        rosterName: string
        slug: string
        photo?: string | null
        nationalities?: Array<{ code: string; name: string }>
        role?: string | null
    }
}

export function PlayerCell({ player }: PlayerCellProps) {
    const flagCode = player.nationalities?.[0]?.code

    return (
        <div className="flex items-center gap-3">
            <Flag code={flagCode} className="w-6 h-4 lg:w-8 lg:h-5" />
            <Link to={`/player/${player.slug}`} className="flex items-center gap-2 group">
                <div className="relative shrink-0">
                    {player.photo ? (
                        <img referrerPolicy="no-referrer"
                            src={getPlayerImage(player.photo)}
                            alt={player.rosterName}
                            className="w-10 h-10 rounded-lg object-cover bg-pb-graydark border border-white/5"
                        />
                    ) : (
                        <div className="w-10 h-10 rounded-lg bg-pb-graydark border border-white/5" />
                    )}
                </div>
                <div className="flex flex-col">
                    <span className="text-sm font-bold text-white group-hover:text-brand-500 transition-colors">
                        {player.rosterName}
                    </span>
                </div>
            </Link>
        </div>
    )
}
