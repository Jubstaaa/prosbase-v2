// Player and team URLs keep letters from every script (호희, alén-stark): thousands of stored
// slugs already look like this. Slug libraries transliterate to ASCII and drop Hangul, which
// would leave those names empty, so this stays hand-written.
export function slugify(value: string | number): string {
    return String(value)
        .normalize('NFKC')
        .toLowerCase()
        .replace(/&/g, '-and-')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
}
