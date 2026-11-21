// Stream links come from Leaguepedia's free-text Stream field (any scheme, subdomain, query
// or trailing path) or are typed in the admin, so they are read by host, not by substring of
// the whole link. The host tokens are the substrings the player sync used to match, so every
// host it filed under a platform still lands there: links are upserted per platform and never
// deleted, and a link that moved platform would be stored twice.

const TWITCH_LOGIN = /^\w{2,25}$/

const PLATFORM_HOSTS: { platform: string; hostTokens: string[]; paths?: string[] }[] = [
    { platform: 'TWITCH', hostTokens: ['twitch.tv'] },
    { platform: 'KICK', hostTokens: ['kick.com'] },
    { platform: 'SOOP', hostTokens: ['sooplive', 'afreecatv'] },
    { platform: 'YOUTUBE_LIVE', hostTokens: ['youtube.com'], paths: ['/live', '/@'] },
    { platform: 'DOUYU', hostTokens: ['douyu'] },
    { platform: 'HUYA', hostTokens: ['huya'] },
    { platform: 'BILIBILI', hostTokens: ['bilibili'] },
]

function parseLink(link: string): URL | null {
    const trimmed = link.trim()
    return URL.parse(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
}

function isOnHost(url: URL, host: string): boolean {
    return url.hostname === host || url.hostname.endsWith(`.${host}`)
}

export function streamPlatform(link: string): string {
    const url = parseLink(link)
    if (!url) return 'STREAM'
    const match = PLATFORM_HOSTS.find(
        ({ hostTokens, paths }) =>
            hostTokens.some((token) => url.hostname.includes(token)) && (!paths || paths.some((path) => url.pathname.startsWith(path))),
    )
    return match?.platform ?? 'STREAM'
}

// A bare value counts as a login, as the admin accepts one on its own.
export function twitchLogin(link: string): string | null {
    const url = parseLink(link)
    if (!url) return null
    const login = isOnHost(url, 'twitch.tv') ? url.pathname.split('/')[1] : link.trim()
    return login && TWITCH_LOGIN.test(login) ? login.toLowerCase() : null
}
