import { cn } from '@/lib/utils.ts'

export function LivePulse({ className }: { className?: string }) {
    return (
        <span className={cn('relative w-4 h-4 flex items-center justify-center', className)} aria-hidden="true">
            <span className="w-2.5 h-2.5 bg-red-500 rounded-full z-10 relative" />
            <span className="absolute inset-0 rounded-full bg-red-500/40 animate-ping" />
        </span>
    )
}
