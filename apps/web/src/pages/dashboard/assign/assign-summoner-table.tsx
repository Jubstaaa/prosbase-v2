import { VirtualList } from '@/components/virtual-list.tsx'
import { SummonerRow, type Summoner } from '@/pages/dashboard/assign/assign-summoner-row.tsx'

const COLUMNS = ['Summoner', 'Region', 'Rating', 'Player', 'Action']

interface SummonerTableProps {
    summoners: Summoner[]
    onAssign: (summoner: Summoner) => void
    onUnassign: (summoner: Summoner) => void
    onDelete: (summoner: Summoner) => void
}

export function SummonerTable({ summoners, onAssign, onUnassign, onDelete }: SummonerTableProps) {
    return (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
            <table className="w-full">
                <thead>
                    <tr className="bg-pb-grayhover/60 text-left">
                        {COLUMNS.map((column) => (
                            <th key={column} className="h-10 px-4 text-2xs font-extrabold uppercase text-white/60">
                                {column}
                            </th>
                        ))}
                    </tr>
                </thead>
            </table>
            <VirtualList
                items={summoners}
                estimateSize={58}
                className="min-h-[240px]"
                renderItem={(summoner, index) => (
                    <SummonerRow
                        key={summoner.puuid}
                        summoner={summoner}
                        index={index}
                        onAssign={onAssign}
                        onUnassign={onUnassign}
                        onDelete={onDelete}
                    />
                )}
            />
        </div>
    )
}
