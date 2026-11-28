import { cn } from '@/lib/cn.ts'

export function LivePulse({ className }: { className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'relative w-4 h-4 flex items-center justify-center',
                className
            )}>
            <span className="w-2.5 h-2.5 bg-red-500 rounded-full z-10 relative" />
            <span className="absolute inset-0 rounded-full bg-red-500/40 animate-ping" />
        </span>
    )
}
