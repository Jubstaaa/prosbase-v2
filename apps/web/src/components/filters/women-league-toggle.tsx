import { Toggle } from '@/components/ui/toggle.tsx'
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip.tsx'

interface WomenLeagueToggleProps {
    active: boolean
    onClick: () => void
}

export function WomenLeagueToggle({ active, onClick }: WomenLeagueToggleProps) {
    return (
        <Tooltip delayDuration={300}>
            <TooltipTrigger asChild>
                <Toggle
                    className="h-10 rounded-xl border border-white/5 bg-pb-graydark px-4 text-sm font-semibold whitespace-nowrap text-white/65 transition-all hover:bg-pb-grayhover hover:text-white/65 aria-pressed:bg-brand-700 aria-pressed:text-white"
                    onPressedChange={onClick}
                    pressed={active}>
                    Women
                </Toggle>
            </TooltipTrigger>
            <TooltipContent>
                Players from women's and marginalized-gender leagues
            </TooltipContent>
        </Tooltip>
    )
}
