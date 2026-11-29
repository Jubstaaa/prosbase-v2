import type { PlayerProfile } from '@prosbase/shared/player'

export function getStreamSource(player: PlayerProfile | undefined) {
    if (player?.stream) {
        return { stream: player.stream, type: 'live' as const }
    }

    const twitchLink = player?.socialLinks.find(
        link => link.platform === 'TWITCH' || link.link.includes('twitch.tv/')
    )
    if (twitchLink) {
        return {
            link: twitchLink.link,
            platform: 'TWITCH',
            type: 'social' as const,
        }
    }

    return null
}
