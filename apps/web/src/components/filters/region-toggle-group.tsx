import { SUMMONER_REGIONS } from '@prosbase/shared/constants'

import { exclusiveSelection } from '@/components/filters/toggle-selection.ts'
import { Icon } from '@/components/icons/icon.tsx'
import { RegionIcon } from '@/components/lol/region-icon.tsx'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group.tsx'
import { Toggle } from '@/components/ui/toggle.tsx'

const REGION_CODES = SUMMONER_REGIONS.map(region => region.code)
const BUTTON_CLASS =
    'flex h-auto min-w-0 flex-col items-center gap-1 bg-transparent px-2 py-1 text-3xs font-bold text-white/50 transition-all hover:bg-transparent hover:text-brand-500 data-[state=on]:bg-transparent data-[state=on]:text-brand-500'

interface RegionToggleGroupProps {
    onChange: (region: null | string) => void
    value: null | string
}

export function RegionToggleGroup({ onChange, value }: RegionToggleGroupProps) {
    const current = REGION_CODES.find(code => code === value) ?? null

    return (
        <div className="w-full hidden lg:flex px-1 py-1 justify-between items-center rounded-xl bg-pb-graydark">
            <Toggle
                className={BUTTON_CLASS}
                onPressedChange={() => {
                    if (current !== null) onChange(null)
                }}
                pressed={current === null}>
                <Icon className="h-5 w-5" type="leagues" />
                ALL
            </Toggle>
            <ToggleGroup
                aria-label="Regions"
                className="contents"
                onValueChange={selected => {
                    onChange(
                        exclusiveSelection(selected, REGION_CODES, current)
                    )
                }}
                spacing={0}
                type="multiple"
                value={current ? [current] : []}>
                {SUMMONER_REGIONS.map(region => (
                    <ToggleGroupItem
                        className={BUTTON_CLASS}
                        key={region.code}
                        value={region.code}>
                        <RegionIcon
                            alt=""
                            className="h-5 w-5"
                            region={region.code}
                        />
                        {region.code}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
        </div>
    )
}
