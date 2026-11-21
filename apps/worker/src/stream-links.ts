// Stream links come from Leaguepedia's free-text Stream field (any scheme, subdomain, query
// or trailing path) or are typed in the admin, so they are read by host, never by substring.

const TWITCH_LOGIN = /^\w{2,25}$/

const PLATFORM_HOSTS: { platform: string; hosts: string[]; paths?: string[] }[] = [
    { platform: 'TWITCH', hosts: ['twitch.tv'] },
    { platform: 'KICK', hosts: ['kick.com'] },
    { platform: 'SOOP', hosts: ['sooplive.co.kr', 'sooplive.com', 'afreecatv.com'] },
    { platform: 'YOUTUBE_LIVE', hosts: ['youtube.com'], paths: ['/live', '/@'] },
    { platform: 'DOUYU', hosts: ['douyu.com'] },
    { platform: 'HUYA', hosts: ['huya.com'] },
    { platform: 'BILIBILI', hosts: ['bilibili.com'] },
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
        ({ hosts, paths }) => hosts.some((host) => isOnHost(url, host)) && (!paths || paths.some((path) => url.pathname.startsWith(path))),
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
