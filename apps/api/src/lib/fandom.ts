// Leaguepedia players keep their wiki page id as their id, and MediaWiki resolves a page id
// to the page through `curid`, so the link survives a page rename. Manual players have
// negative ids and no wiki page.
export function playerSourceCell(source: string, id: number): string | { text: string; hyperlink: string } {
    if (source !== 'fandom') return source

    const url = `https://lol.fandom.com/index.php?curid=${id}`
    return { text: url, hyperlink: url }
}
