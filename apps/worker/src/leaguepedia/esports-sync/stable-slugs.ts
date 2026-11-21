function isSlugForBase(slug: string, base: string): boolean {
    return slug === base || (slug.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1)))
}

// Slugs are public URLs. A row keeps its slug while its name still produces it; a new or
// renamed row takes the first free one, checked against every slug in the table (manual and
// mixed-case ones included), not only against this run's rows.
export function assignStableSlugs(rows: { id: number; base: string }[], existing: Map<number, string>): Map<number, string> {
    const taken = new Set([...existing.values()].map((slug) => slug.toLowerCase()))
    const slugById = new Map<number, string>()
    const pending: { id: number; base: string }[] = []

    for (const { id, base } of rows.toSorted((a, b) => a.id - b.id)) {
        if (!id) continue
        const current = existing.get(id)

        if (current && isSlugForBase(current, base)) {
            slugById.set(id, current)
            continue
        }

        if (current) taken.delete(current.toLowerCase())
        pending.push({ id, base })
    }

    for (const { id, base } of pending) {
        let slug = base
        for (let suffix = 1; taken.has(slug); suffix++) slug = `${base}-${suffix}`
        taken.add(slug)
        slugById.set(id, slug)
    }

    return slugById
}
