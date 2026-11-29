import { cn } from '@/lib/cn.ts'

import { ROLE_ICONS } from './role-icon-map.ts'

interface RoleIconProps {
    className?: string
    height?: number | string
    role?: null | string
    width?: number | string
}

export function RoleIcon({
    className,
    height = 16,
    role,
    width = 16,
}: RoleIconProps) {
    const key = role?.toLowerCase()
    if (!key || !Object.hasOwn(ROLE_ICONS, key)) return null
    const Component = ROLE_ICONS[key as keyof typeof ROLE_ICONS]
    return (
        <Component
            className={cn('fill-[#FAFAFA]', className)}
            height={height}
            width={width}
        />
    )
}
