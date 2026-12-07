export function exclusiveSelection<K extends string>(
    selected: readonly string[],
    options: readonly K[],
    current: K | null
): K | null {
    return (
        options.find(
            option => selected.includes(option) && option !== current
        ) ?? null
    )
}
