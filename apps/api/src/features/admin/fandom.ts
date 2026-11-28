export function playerSourceCell(
    source: string,
    id: number
): string | { hyperlink: string; text: string } {
    if (source !== 'fandom') return source

    const url = `https://lol.fandom.com/index.php?curid=${id}`
    return { hyperlink: url, text: url }
}
