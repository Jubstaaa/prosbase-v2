import { ChevronDown, ChevronRight } from 'lucide-react'

import type { SvgProps } from './svg-props.ts'

export function ArrowBottom(props: SvgProps) {
    return <ChevronDown size={16} strokeWidth={3} {...props} />
}

export function ArrowRight(props: SvgProps) {
    return <ChevronRight size={16} strokeWidth={3} {...props} />
}
