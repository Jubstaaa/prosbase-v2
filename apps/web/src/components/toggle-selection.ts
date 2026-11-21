import type { Key } from '@heroui/react'

// One-of-many filters are kept as pressed toggle buttons, which can also be switched off, rather
// than radios, which cannot. The group runs in multiple mode and this keeps only the newest press.
export function exclusiveSelection<K extends string>(keys: Set<Key> | 'all', options: readonly K[], current: K | null): K | null {
    if (keys === 'all') return current
    return options.find((option) => keys.has(option) && option !== current) ?? null
}
