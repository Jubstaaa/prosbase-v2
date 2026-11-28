const TWITCH_LOGIN = /^\w{2,25}$/

const PLATFORM_HOSTS: {
    hostTokens: string[]
    paths?: string[]
    platform: string
}[] = [
    { hostTokens: ['twitch.tv'], platform: 'TWITCH' },
    { hostTokens: ['kick.com'], platform: 'KICK' },
    { hostTokens: ['sooplive', 'afreecatv'], platform: 'SOOP' },
    {
        hostTokens: ['youtube.com'],
        paths: ['/live', '/@'],
        platform: 'YOUTUBE_LIVE',
    },
    { hostTokens: ['douyu'], platform: 'DOUYU' },
    { hostTokens: ['huya'], platform: 'HUYA' },
    { hostTokens: ['bilibili'], platform: 'BILIBILI' },
]

export function streamPlatform(link: string): string {
    const url = parseLink(link)
    if (!url) return 'STREAM'
    const match = PLATFORM_HOSTS.find(
        ({ hostTokens, paths }) =>
            hostTokens.some(token => url.hostname.includes(token)) &&
            (!paths || paths.some(path => url.pathname.startsWith(path)))
    )
    return match?.platform ?? 'STREAM'
}

export function twitchLogin(link: string): null | string {
    const url = parseLink(link)
    if (!url) return null
    const login = isOnHost(url, 'twitch.tv')
        ? url.pathname.split('/')[1]
        : link.trim()
    return login && TWITCH_LOGIN.test(login) ? login.toLowerCase() : null
}

function isOnHost(url: URL, host: string): boolean {
    return url.hostname === host || url.hostname.endsWith(`.${host}`)
}

function parseLink(link: string): null | URL {
    const trimmed = link.trim()
    return URL.parse(
        /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    )
}
