import { type Role, ROLES } from '@prosbase/shared/constants'

import { exclusiveSelection } from '@/components/filters/toggle-selection.ts'
import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group.tsx'

interface RoleToggleGroupProps {
    onChange: (role: null | Role) => void
    value: null | Role
}

export function RoleToggleGroup({ onChange, value }: RoleToggleGroupProps) {
    return (
        <ToggleGroup
            aria-label="Roles"
            className="flex overflow-hidden rounded-xl border border-white/5"
            onValueChange={selected => {
                onChange(exclusiveSelection(selected, ROLES, value))
            }}
            spacing={0}
            type="multiple"
            value={value ? [value] : []}>
            {ROLES.map(role => (
                <ToggleGroupItem
                    aria-label={role}
                    className="flex h-10 w-10 min-w-0 items-center justify-center rounded-none bg-pb-graydark opacity-60 transition-all hover:bg-pb-grayhover data-[state=on]:bg-brand-500 data-[state=on]:opacity-100"
                    key={role}
                    value={role}>
                    <RoleIcon className="h-4 w-4" role={role} />
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    )
}
