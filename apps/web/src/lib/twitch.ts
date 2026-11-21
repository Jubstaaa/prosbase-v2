const TWITCH_HOSTS = new Set(['twitch.tv', 'www.twitch.tv', 'm.twitch.tv'])

// Twitch refuses to play an embed unless `parent` names the page's own host.
export function twitchEmbedUrl(channel: string, parent: string = window.location.hostname): string {
    const url = new URL('https://player.twitch.tv/')
    url.searchParams.set('channel', channel)
    url.searchParams.set('parent', parent)
    return url.toString()
}

export function twitchPreviewUrl(channel: string): string {
    return `https://static-cdn.jtvnw.net/previews-ttv/live_user_${encodeURIComponent(channel)}-640x360.jpg`
}

export function twitchUsername(link: string | null | undefined): string | null {
    if (!link || !URL.canParse(link)) return null
    const url = new URL(link)
    if (!TWITCH_HOSTS.has(url.hostname)) return null
    return url.pathname.split('/').find(Boolean) ?? null
}
