export function extractYoutubeId(url: string): string | null {
    try {
        const parsed = new URL(url)
        if (parsed.hostname.includes('youtu.be')) return parsed.pathname.slice(1) || null
        if (parsed.pathname.startsWith('/shorts/')) return parsed.pathname.split('/')[2] || null
        return parsed.searchParams.get('v')
    } catch {
        // Video links are entered by hand in the dashboard; one that is not a URL has no video id.
        return null
    }
}
