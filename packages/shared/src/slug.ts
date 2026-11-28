export function slugify(value: number | string): string {
    return String(value)
        .normalize('NFKC')
        .toLowerCase()
        .replaceAll('&', '-and-')
        .replaceAll(/[^\p{L}\p{N}]+/gu, '-')
        .replaceAll(/^-+|-+$/g, '')
}
