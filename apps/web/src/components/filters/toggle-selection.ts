import type { Key } from '@heroui/react'

export function exclusiveSelection<K extends string>(
    keys: 'all' | Set<Key>,
    options: readonly K[],
    current: K | null
): K | null {
    if (keys === 'all') return current
    return (
        options.find(option => keys.has(option) && option !== current) ?? null
    )
}
