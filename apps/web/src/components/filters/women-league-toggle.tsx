import { ToggleButton, Tooltip } from '@heroui/react'

interface WomenLeagueToggleProps {
    active: boolean
    onClick: () => void
}

export function WomenLeagueToggle({ active, onClick }: WomenLeagueToggleProps) {
    return (
        <Tooltip delay={300}>
            <ToggleButton
                className="h-10 rounded-xl border border-white/5 px-4 text-sm font-semibold whitespace-nowrap transition-all md:h-10 [--toggle-button-bg-hover:var(--color-pb-grayhover)] [--toggle-button-bg-pressed:var(--color-pb-grayhover)] [--toggle-button-bg-selected-hover:var(--color-brand-700)] [--toggle-button-bg-selected-pressed:var(--color-brand-700)] [--toggle-button-bg-selected:var(--color-brand-700)] [--toggle-button-bg:var(--color-pb-graydark)] [--toggle-button-fg-selected:var(--color-white)] [--toggle-button-fg:rgb(255_255_255/0.65)]"
                isSelected={active}
                onChange={onClick}>
                Women
            </ToggleButton>
            <Tooltip.Content>
                Players from women's and marginalized-gender leagues
            </Tooltip.Content>
        </Tooltip>
    )
}
