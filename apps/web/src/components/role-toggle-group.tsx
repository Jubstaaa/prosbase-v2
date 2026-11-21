import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import { ROLES, type Role } from '@prosbase/shared'
import { RoleIcon } from '@/components/role-icon.tsx'
import { exclusiveSelection } from '@/components/toggle-selection.ts'

interface RoleToggleGroupProps {
    value: Role | null
    /** Called with null when the selected role is pressed again. */
    onChange: (role: Role | null) => void
}

export function RoleToggleGroup({ value, onChange }: RoleToggleGroupProps) {
    return (
        <ToggleButtonGroup
            aria-label="Roles"
            selectionMode="multiple"
            selectedKeys={value ? [value] : []}
            onSelectionChange={(keys) => onChange(exclusiveSelection(keys, ROLES, value))}
            className="flex overflow-hidden rounded-xl border border-white/5"
        >
            {ROLES.map((role) => (
                <ToggleButton
                    key={role}
                    id={role}
                    aria-label={role}
                    isIconOnly
                    className="flex h-10 w-10 min-w-0 items-center justify-center rounded-none bg-pb-graydark opacity-60 transition-all data-[hovered=true]:bg-pb-grayhover data-[selected=true]:bg-brand-500 data-[selected=true]:opacity-100"
                >
                    <RoleIcon role={role} className="h-4 w-4" />
                </ToggleButton>
            ))}
        </ToggleButtonGroup>
    )
}
