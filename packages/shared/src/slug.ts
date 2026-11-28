export function slugify(value: number | string): string {
    return String(value)
        .normalize('NFKC')
        .toLowerCase()
        .replace(/&/g, '-and-')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
}
