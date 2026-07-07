export function getStreamSource(player: any) {
    if (player?.stream) {
        return { type: 'live' as const, stream: player.stream }
    }

    const twitchLink = player?.socialLinks?.find((link: any) => link.platform === 'TWITCH' || link.link?.includes('twitch.tv/'))
    if (twitchLink) {
        return { type: 'social' as const, platform: 'TWITCH', link: twitchLink.link }
    }

    return null
}
