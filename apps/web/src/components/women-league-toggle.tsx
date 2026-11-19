import { Tooltip } from '@heroui/react'
import { cn } from '@/lib/utils.ts'

interface WomenLeagueToggleProps {
    active: boolean
    onClick: () => void
}

export function WomenLeagueToggle({ active, onClick }: WomenLeagueToggleProps) {
    return (
        <Tooltip delay={300}>
            <Tooltip.Trigger>
                <button
                    type="button"
                    aria-pressed={active}
                    onClick={onClick}
                    className={cn(
                        'px-4 h-10 rounded-xl border border-white/5 text-sm font-semibold whitespace-nowrap transition-all',
                        active ? 'bg-brand-700 text-white' : 'bg-pb-graydark text-white/65 hover:bg-pb-grayhover',
                    )}
                >
                    Women
                </button>
            </Tooltip.Trigger>
            <Tooltip.Content>Players from women's and marginalized-gender leagues</Tooltip.Content>
        </Tooltip>
    )
}
