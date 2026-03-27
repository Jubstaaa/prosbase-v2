import { cn, getRankImage } from '@/lib/utils.ts'

interface RatingCellProps {
    rank: string
    leaguePoints: number
}

export function RatingCell({ rank, leaguePoints }: RatingCellProps) {
    const tier = rank.split(' ')[0]?.substring(0, 2).toUpperCase()
    const rankImage = getRankImage(rank)

    return (
        <div className="flex items-center gap-3">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
                <img referrerPolicy="no-referrer" src={rankImage} alt={rank} className="w-full h-full object-contain" />
            </div>
            <div className="flex items-center gap-1 text-[13px] font-bold">
                <span className="text-[#65e2f3]">{tier}</span>
                <span className="text-white">{leaguePoints} LP</span>
            </div>
        </div>
    )
}
