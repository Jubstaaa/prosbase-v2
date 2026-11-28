import { getRankImage } from '@/lib/images.ts'

interface RatingCellProps {
    leaguePoints: number
    rank: string
}

export function RatingCell({ leaguePoints, rank }: RatingCellProps) {
    const tier = rank.split(' ')[0]?.substring(0, 2).toUpperCase()
    const rankImage = getRankImage(rank)

    return (
        <div className="flex items-center gap-3">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
                <img
                    alt={rank}
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                    src={rankImage}
                />
            </div>
            <div className="flex items-center gap-1 text-[13px] font-bold">
                <span className="text-[#65e2f3]">{tier}</span>
                <span className="text-white">{leaguePoints} LP</span>
            </div>
        </div>
    )
}
