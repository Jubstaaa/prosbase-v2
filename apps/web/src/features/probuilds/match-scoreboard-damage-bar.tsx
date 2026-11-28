import { cn } from '@/lib/cn.ts'
import { formatNumber } from '@/lib/format.ts'

export function DamageBar({
    className,
    damage,
    maxDamage,
}: {
    className?: string
    damage: number
    maxDamage: number
}) {
    const width = maxDamage > 0 ? Math.min(100, (damage / maxDamage) * 100) : 0

    return (
        <div
            className={cn(
                'relative w-16 h-4 mx-auto rounded bg-[#cd3e3e]/20',
                className
            )}>
            <div
                className="absolute inset-y-0 left-0 rounded bg-[#cd3e3e]"
                style={{ width: `${width}%` }}
            />
            <span className="relative z-10 flex items-center justify-center h-full text-[10px] font-bold tabular-nums text-white">
                {formatNumber(damage)}
            </span>
        </div>
    )
}
