import type { PlayerProfile } from '@prosbase/shared'

export function getStreamSource(player: PlayerProfile | undefined) {
    if (player?.stream) {
        return { type: 'live' as const, stream: player.stream }
    }

    const twitchLink = player?.socialLinks.find((link) => link.platform === 'TWITCH' || link.link.includes('twitch.tv/'))
    if (twitchLink) {
        return { type: 'social' as const, platform: 'TWITCH', link: twitchLink.link }
    }

    return null
}
