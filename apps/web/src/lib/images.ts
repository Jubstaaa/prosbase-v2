import { createDdragon } from '@lolmath/ddragon'

import { isRankTier } from './lol/rank-tiers.ts'

export const CDN_URL = 'https://prosbasev2.fra1.cdn.digitaloceanspaces.com'

const GHOST_PLAYER_IMAGE_URL =
    'https://prosbasev2.fra1.digitaloceanspaces.com/system/ghost-player.webp'

const FANDOM_IMAGE_HOST = 'static.wikia.nocookie.net'
const DEFAULT_IMAGE_WIDTH = 256

export function getPlayerHeroImage(photo: null | string): string {
    return getPlayerImage(photo, 640)
}

export function getPlayerImage(
    photo: null | string | undefined,
    width = DEFAULT_IMAGE_WIDTH
): string {
    if (!photo) return GHOST_PLAYER_IMAGE_URL
    return fandomThumbnail(photo, width)
}

export function getTeamLogo(
    logo: null | string,
    width = DEFAULT_IMAGE_WIDTH
): string {
    if (!logo) return ''
    return fandomThumbnail(logo, width)
}

function fandomThumbnail(url: string, width: number): string {
    if (!URL.canParse(url)) return url
    const parsed = new URL(url)
    if (
        parsed.hostname !== FANDOM_IMAGE_HOST ||
        parsed.pathname.includes('/scale-to-width')
    )
        return url

    const revision = parsed.pathname.endsWith('/revision/latest')
        ? ''
        : '/revision/latest'
    parsed.pathname = `${parsed.pathname}${revision}/scale-to-width-down/${width}`
    return parsed.toString()
}

const splashImages = createDdragon({ language: 'en_US' }).images

export function getChampionSplash(championId: string): string {
    return splashImages.splash(championId, 0)
}

export function getRankImage(rank: null | string): string {
    const tier = rank?.split(' ')[0]?.toLowerCase() ?? ''
    return `/ranks/${isRankTier(tier) ? tier : 'unranked'}.webp`
}
