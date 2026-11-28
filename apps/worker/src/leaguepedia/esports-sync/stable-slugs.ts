export function assignStableSlugs(
    rows: { base: string; id: number }[],
    existing: Map<number, string>
): Map<number, string> {
    const taken = new Set(
        [...existing.values()].map(slug => slug.toLowerCase())
    )
    const slugById = new Map<number, string>()
    const pending: { base: string; id: number }[] = []

    for (const { base, id } of rows.toSorted((a, b) => a.id - b.id)) {
        if (!id) continue
        const current = existing.get(id)

        if (current && isSlugForBase(current, base)) {
            slugById.set(id, current)
            continue
        }

        if (current) taken.delete(current.toLowerCase())
        pending.push({ base, id })
    }

    for (const { base, id } of pending) {
        let slug = base
        for (let suffix = 1; taken.has(slug); suffix++)
            slug = `${base}-${suffix}`
        taken.add(slug)
        slugById.set(id, slug)
    }

    return slugById
}

function isSlugForBase(slug: string, base: string): boolean {
    return (
        slug === base ||
        (slug.startsWith(`${base}-`) &&
            /^\d+$/.test(slug.slice(base.length + 1)))
    )
}
