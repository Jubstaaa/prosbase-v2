import { cn } from '@/lib/cn.ts'
import {
    type DdragonRuneTree,
    statShardColor,
    statShardIcon,
} from '@/lib/lol/ddragon.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

const RUNE_TREE_COLORS: Record<number, string> = {
    8000: '#C8AA6E',
    8100: '#F83B52',
    8200: '#9FAF69',
    8300: '#26DDEB',
    8400: '#A1D586',
}
export function RuneTree({
    isPrimary,
    selectedPerks,
    statShards,
    tree,
}: {
    isPrimary: boolean
    selectedPerks: number[]
    statShards?: number[]
    tree: DdragonRuneTree
}) {
    const ddragon = useDdragon()
    const treeColor = RUNE_TREE_COLORS[tree.id] ?? '#AD5CFF'

    return (
        <div className="flex-1 flex flex-col justify-start items-start rounded-xl border border-white/5 overflow-hidden flex-shrink-0 min-w-0">
            <div className="w-full flex px-4 py-2.5 items-center gap-2 bg-[#202020]">
                <img
                    alt=""
                    className="w-6 h-6 object-contain rounded-full"
                    referrerPolicy="no-referrer"
                    src={ddragon.rune(tree)}
                />
                <span
                    className="text-sm font-bold"
                    style={{ color: treeColor }}>
                    {tree.name}
                </span>
            </div>

            {isPrimary && tree.slots[0] && (
                <div className="w-full flex justify-center items-center py-2">
                    {tree.slots[0].runes.map(rune => {
                        const selected = selectedPerks.includes(rune.id)
                        return (
                            <div className="p-1 flex-shrink-0" key={rune.id}>
                                <img
                                    alt={rune.name}
                                    className={cn(
                                        'w-14 h-14 object-contain rounded-full',
                                        selected ? '' : 'grayscale opacity-40'
                                    )}
                                    referrerPolicy="no-referrer"
                                    src={ddragon.rune(rune)}
                                />
                            </div>
                        )
                    })}
                </div>
            )}

            <div className="grid grid-cols-3 gap-3 px-4 py-3 w-full">
                {tree.slots
                    .slice(1)
                    .flatMap(slot => slot.runes)
                    .filter(rune => rune.id >= 8000)
                    .map(rune => {
                        const selected = selectedPerks.includes(rune.id)
                        return (
                            <div className="flex justify-center" key={rune.id}>
                                <img
                                    alt={rune.name}
                                    className={cn(
                                        'w-9 h-9 object-contain rounded-full transition-all',
                                        selected ? '' : 'grayscale opacity-40'
                                    )}
                                    referrerPolicy="no-referrer"
                                    src={ddragon.rune(rune)}
                                    style={
                                        selected
                                            ? {
                                                  border: `1px solid ${treeColor}`,
                                                  filter: `drop-shadow(0 0 4px ${treeColor}50)`,
                                              }
                                            : undefined
                                    }
                                />
                            </div>
                        )
                    })}
            </div>

            {!isPrimary && statShards && statShards.length > 0 && (
                <div className="w-full flex justify-center items-center py-3 border-t border-white/5 gap-6">
                    {statShards.map((shardId, i) => {
                        const icon = statShardIcon(shardId)
                        return icon ? (
                            <img
                                alt=""
                                className="w-6 h-6 object-contain rounded-full"
                                key={i}
                                referrerPolicy="no-referrer"
                                src={icon}
                                style={{
                                    border: `1px solid ${statShardColor(shardId)}`,
                                }}
                            />
                        ) : null
                    })}
                </div>
            )}
        </div>
    )
}
