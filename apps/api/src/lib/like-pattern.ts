// Searches are literal text: without escaping, a `_` or `%` typed into a search box is a
// LIKE wildcard and a search for "_" matches every row. Backslash is Postgres' default LIKE
// escape character, so it is escaped too. Neither drizzle nor the driver ships this helper.
function escapeLike(term: string) {
    return term.replace(/[\\%_]/g, '\\$&')
}

export function containsPattern(term: string) {
    return `%${escapeLike(term)}%`
}

export function prefixPattern(term: string) {
    return `${escapeLike(term)}%`
}
