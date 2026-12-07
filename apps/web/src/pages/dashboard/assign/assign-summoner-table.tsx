import { VirtualList } from '@/components/shared/virtual-list.tsx'
import {
    type Summoner,
    SummonerRow,
} from '@/pages/dashboard/assign/assign-summoner-row.tsx'

const COLUMNS = ['Summoner', 'Region', 'Rating', 'Player', 'Action']

interface SummonerTableProps {
    onAssign: (summoner: Summoner) => void
    onDelete: (summoner: Summoner) => void
    onUnassign: (summoner: Summoner) => void
    summoners: Summoner[]
}

export function SummonerTable({
    onAssign,
    onDelete,
    onUnassign,
    summoners,
}: SummonerTableProps) {
    return (
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
            <table className="w-full">
                <thead>
                    <tr className="bg-pb-grayhover/60 text-left">
                        {COLUMNS.map(column => (
                            <th
                                className="h-10 px-4 text-2xs font-extrabold uppercase text-white/60"
                                key={column}>
                                {column}
                            </th>
                        ))}
                    </tr>
                </thead>
            </table>
            <VirtualList
                className="min-h-[240px]"
                estimateSize={58}
                items={summoners}
                renderItem={(summoner, index) => (
                    <SummonerRow
                        index={index}
                        key={summoner.puuid}
                        onAssign={onAssign}
                        onDelete={onDelete}
                        onUnassign={onUnassign}
                        summoner={summoner}
                    />
                )}
            />
        </div>
    )
}
