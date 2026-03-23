import { useState, useEffect } from 'react'

type Breakpoint = 'sm' | 'md' | 'lg' | 'xl' | '2xl'

interface BreakpointColumns {
    default: number
    sm?: number
    md?: number
    lg?: number
    xl?: number
    '2xl'?: number
}

const BREAKPOINTS: Record<Breakpoint, number> = {
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
    '2xl': 1536,
}

const ORDERED: Breakpoint[] = ['2xl', 'xl', 'lg', 'md', 'sm']

export function useColumns(config: BreakpointColumns): number {
    const [columns, setColumns] = useState(() => resolve(config))

    useEffect(() => {
        const update = () => setColumns(resolve(config))
        window.addEventListener('resize', update)
        return () => window.removeEventListener('resize', update)
    }, [config])

    return columns
}

function resolve(config: BreakpointColumns): number {
    const w = typeof window !== 'undefined' ? window.innerWidth : 0
    for (const bp of ORDERED) {
        if (config[bp] !== undefined && w >= BREAKPOINTS[bp]) {
            return config[bp]!
        }
    }
    return config.default
}
