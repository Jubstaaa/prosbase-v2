import { type DdragonRuneTree, runeIcon, statShardIcon, statShardColor } from '@/lib/ddragon.ts'
import { cn } from '@/lib/utils.ts'

const RUNE_TREE_COLORS: Record<number, string> = {
    8100: '#F83B52',
    8300: '#26DDEB',
    8000: '#C8AA6E',
    8200: '#9FAF69',
    8400: '#A1D586',
}
export function RuneTree({
    tree,
    isPrimary,
    selectedPerks,
    statShards,
}: {
    tree: DdragonRuneTree
    isPrimary: boolean
    selectedPerks: number[]
    statShards?: number[]
}) {
    const treeColor = RUNE_TREE_COLORS[tree.id] ?? '#AD5CFF'

    return (
        <div className="flex-1 flex flex-col justify-start items-start rounded-xl border border-white/5 overflow-hidden flex-shrink-0 min-w-0">
            <div className="w-full flex px-4 py-2.5 items-center gap-2 bg-[#202020]">
                <img referrerPolicy="no-referrer" src={runeIcon(tree.icon)} className="w-6 h-6 object-contain rounded-full" alt="" />
                <span className="text-sm font-bold" style={{ color: treeColor }}>
                    {tree.name}
                </span>
            </div>

            {isPrimary && tree.slots[0] && (
                <div className="w-full flex justify-center items-center py-2">
                    {tree.slots[0].runes.map((rune) => {
                        const selected = selectedPerks.includes(rune.id)
                        return (
                            <div className="p-1 flex-shrink-0" key={rune.id}>
                                <img
                                    referrerPolicy="no-referrer"
                                    src={runeIcon(rune.icon)}
                                    className={cn('w-14 h-14 object-contain rounded-full', selected ? '' : 'grayscale opacity-40')}
                                    alt={rune.name}
                                />
                            </div>
                        )
                    })}
                </div>
            )}

            <div className="grid grid-cols-3 gap-3 px-4 py-3 w-full">
                {tree.slots
                    .slice(1)
                    .flatMap((slot) => slot.runes)
                    .filter((rune) => rune.id >= 8000)
                    .map((rune) => {
                        const selected = selectedPerks.includes(rune.id)
                        return (
                            <div className="flex justify-center" key={rune.id}>
                                <img
                                    referrerPolicy="no-referrer"
                                    src={runeIcon(rune.icon)}
                                    className={cn(
                                        'w-9 h-9 object-contain rounded-full transition-all',
                                        selected ? '' : 'grayscale opacity-40',
                                    )}
                                    style={
                                        selected
                                            ? {
                                                  border: `1px solid ${treeColor}`,
                                                  filter: `drop-shadow(0 0 4px ${treeColor}50)`,
                                              }
                                            : undefined
                                    }
                                    alt={rune.name}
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
                                referrerPolicy="no-referrer"
                                key={i}
                                src={icon}
                                className="w-6 h-6 object-contain rounded-full"
                                style={{ border: `1px solid ${statShardColor(shardId)}` }}
                                alt=""
                            />
                        ) : null
                    })}
                </div>
            )}
        </div>
    )
}
