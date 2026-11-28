import { useEffect, useState } from 'react'

type Breakpoint = '2xl' | 'lg' | 'md' | 'sm' | 'xl'

interface BreakpointColumns {
    '2xl'?: number
    'default': number
    'lg'?: number
    'md'?: number
    'sm'?: number
    'xl'?: number
}

const BREAKPOINTS: Record<Breakpoint, number> = {
    '2xl': 1536,
    'lg': 1024,
    'md': 768,
    'sm': 640,
    'xl': 1280,
}

const ORDERED: Breakpoint[] = ['2xl', 'xl', 'lg', 'md', 'sm']

export function useColumns(config: BreakpointColumns): number {
    const [columns, setColumns] = useState(() => resolve(config))

    useEffect(() => {
        const update = () => {
            setColumns(resolve(config))
        }
        window.addEventListener('resize', update)
        return () => {
            window.removeEventListener('resize', update)
        }
    }, [config])

    return columns
}

function resolve(config: BreakpointColumns): number {
    const w = typeof window !== 'undefined' ? window.innerWidth : 0
    for (const bp of ORDERED) {
        if (config[bp] !== undefined && w >= BREAKPOINTS[bp]) {
            return config[bp]
        }
    }
    return config.default
}
