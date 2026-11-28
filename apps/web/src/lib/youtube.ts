export function extractYoutubeId(url: string): null | string {
    try {
        const parsed = new URL(url)
        if (parsed.hostname.includes('youtu.be'))
            return parsed.pathname.slice(1) || null
        if (parsed.pathname.startsWith('/shorts/'))
            return parsed.pathname.split('/')[2] || null
        return parsed.searchParams.get('v')
    } catch {
        return null
    }
}
