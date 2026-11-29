import type { SvgProps } from './svg-props.ts'

import { ICONS, type IconType } from './icon-map.ts'

export type { IconType }

interface IconProps extends SvgProps {
    type: IconType
}

export function Icon({ type, ...props }: IconProps) {
    const Component = ICONS[type]
    return <Component {...props} />
}
