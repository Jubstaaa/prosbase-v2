import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import { SUMMONER_REGIONS } from '@prosbase/shared/constants'

import { exclusiveSelection } from '@/components/filters/toggle-selection.ts'
import { Icon } from '@/components/icons/icon.tsx'
import { RegionIcon } from '@/components/lol/region-icon.tsx'

const REGION_CODES = SUMMONER_REGIONS.map(region => region.code)
const BUTTON_CLASS =
    'flex h-auto min-w-0 flex-col items-center gap-1 bg-transparent px-2 py-1 text-3xs font-bold text-white/50 transition-all data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-500 data-[selected=true]:bg-transparent data-[selected=true]:text-brand-500'

interface RegionToggleGroupProps {
    onChange: (region: null | string) => void
    value: null | string
}

export function RegionToggleGroup({ onChange, value }: RegionToggleGroupProps) {
    const current = REGION_CODES.find(code => code === value) ?? null

    return (
        <div className="w-full hidden lg:flex px-1 py-1 justify-between items-center rounded-xl bg-pb-graydark">
            <ToggleButton
                className={BUTTON_CLASS}
                isSelected={current === null}
                onChange={() => {
                    if (current !== null) onChange(null)
                }}>
                <Icon className="h-5 w-5" type="leagues" />
                ALL
            </ToggleButton>
            <ToggleButtonGroup
                aria-label="Regions"
                className="contents"
                onSelectionChange={keys => {
                    onChange(exclusiveSelection(keys, REGION_CODES, current))
                }}
                selectedKeys={current ? [current] : []}
                selectionMode="multiple">
                {SUMMONER_REGIONS.map(region => (
                    <ToggleButton
                        className={BUTTON_CLASS}
                        id={region.code}
                        key={region.code}>
                        <RegionIcon
                            alt=""
                            className="h-5 w-5"
                            region={region.code}
                        />
                        {region.code}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
        </div>
    )
}
