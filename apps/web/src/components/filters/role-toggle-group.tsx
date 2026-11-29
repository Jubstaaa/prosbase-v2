import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import { type Role, ROLES } from '@prosbase/shared/constants'

import { exclusiveSelection } from '@/components/filters/toggle-selection.ts'
import { RoleIcon } from '@/components/icons/role-icon.tsx'

interface RoleToggleGroupProps {
    onChange: (role: null | Role) => void
    value: null | Role
}

export function RoleToggleGroup({ onChange, value }: RoleToggleGroupProps) {
    return (
        <ToggleButtonGroup
            aria-label="Roles"
            className="flex overflow-hidden rounded-xl border border-white/5"
            onSelectionChange={keys => {
                onChange(exclusiveSelection(keys, ROLES, value))
            }}
            selectedKeys={value ? [value] : []}
            selectionMode="multiple">
            {ROLES.map(role => (
                <ToggleButton
                    aria-label={role}
                    className="flex h-10 w-10 min-w-0 items-center justify-center rounded-none bg-pb-graydark opacity-60 transition-all data-[hovered=true]:bg-pb-grayhover data-[selected=true]:bg-brand-500 data-[selected=true]:opacity-100"
                    id={role}
                    isIconOnly
                    key={role}>
                    <RoleIcon className="h-4 w-4" role={role} />
                </ToggleButton>
            ))}
        </ToggleButtonGroup>
    )
}
