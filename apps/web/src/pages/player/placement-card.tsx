import { Icon, type IconType } from '@/components/icons/icon.tsx'
import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { RegionIcon } from '@/components/lol/region-icon.tsx'
import { Flag } from '@/components/shared/flag.tsx'

import { classifyPlacementLabel } from './overview-summary.ts'

export function PlacementCard({
    icon,
    label,
    regionCode,
    value,
}: {
    icon?: IconType | undefined
    label: string
    regionCode?: string | undefined
    value?: null | number | undefined
}) {
    return (
        <div className="flex min-h-6 items-center gap-2 border-r border-white/5 last:border-r-0">
            <div className="flex gap-1 items-center">
                <PlacementIcon
                    icon={icon}
                    label={label}
                    regionCode={regionCode}
                />
                <span>{label}</span>
                <span className="font-medium">#{value ?? '-'}</span>
            </div>
        </div>
    )
}

function PlacementIcon({
    icon,
    label,
    regionCode,
}: {
    icon: IconType | undefined
    label: string
    regionCode: string | undefined
}) {
    if (regionCode)
        return <RegionIcon className="w-5 h-5" region={regionCode} />
    if (icon) return <Icon className="w-5 h-5 text-white" type={icon} />

    const kind = classifyPlacementLabel(label)
    switch (kind.kind) {
        case 'country':
            return (
                <>
                    <Icon className="w-4 h-4 text-white" type="all-roles" />
                    <Flag className="!w-5 !h-3.5" code={label} />
                </>
            )
        case 'none':
            return null
        case 'region':
            return <Icon className="w-4 h-4 text-white" type="all-roles" />
        case 'role':
            return <RoleIcon className="w-4 h-4 text-white" role={label} />
        case 'role-country':
            return (
                <>
                    <RoleIcon className="w-4 h-4 text-white" role={kind.role} />
                    <Flag className="!w-5 !h-3.5" code={kind.country} />
                </>
            )
    }
}
