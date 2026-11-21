import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { Icon } from '@/components/icons.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import { exclusiveSelection } from '@/components/toggle-selection.ts'

const REGION_CODES = SUMMONER_REGIONS.map((region) => region.code)
const BUTTON_CLASS =
    'flex h-auto min-w-0 flex-col items-center gap-1 bg-transparent px-2 py-1 text-3xs font-bold text-white/50 transition-all data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-500 data-[selected=true]:bg-transparent data-[selected=true]:text-brand-500'

interface RegionToggleGroupProps {
    /** The selected region code; null is every region. */
    value: string | null
    onChange: (region: string | null) => void
}

// The wide-screen region bar: ALL plus one pressed toggle per region, at most one on.
export function RegionToggleGroup({ value, onChange }: RegionToggleGroupProps) {
    const current = REGION_CODES.find((code) => code === value) ?? null

    return (
        <div className="w-full hidden lg:flex px-1 py-1 justify-between items-center rounded-xl bg-pb-graydark">
            <ToggleButton isSelected={current === null} onChange={() => current !== null && onChange(null)} className={BUTTON_CLASS}>
                <Icon type="leagues" className="h-5 w-5" />
                ALL
            </ToggleButton>
            <ToggleButtonGroup
                aria-label="Regions"
                selectionMode="multiple"
                selectedKeys={current ? [current] : []}
                onSelectionChange={(keys) => onChange(exclusiveSelection(keys, REGION_CODES, current))}
                className="contents"
            >
                {SUMMONER_REGIONS.map((region) => (
                    <ToggleButton key={region.code} id={region.code} className={BUTTON_CLASS}>
                        <RegionIcon region={region.code} alt="" className="h-5 w-5" />
                        {region.code}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
        </div>
    )
}
