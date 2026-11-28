export function prefixPattern(term: string) {
    return `${escapeLike(term)}%`
}

function escapeLike(term: string) {
    return term.replace(/[\\%_]/g, '\\$&')
}
