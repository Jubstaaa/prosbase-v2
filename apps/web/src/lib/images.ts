import { championSplashUrl, fandomImageUrl, HERO_IMAGE_WIDTH } from './image-proxy-paths.ts'
import { isRankTier } from './rank-tiers.ts'

export const CDN_URL = 'https://prosbasev2.fra1.cdn.digitaloceanspaces.com'

const GHOST_PLAYER_IMAGE_URL = 'https://prosbasev2.fra1.digitaloceanspaces.com/system/ghost-player.webp'

const DEFAULT_IMAGE_WIDTH = 256

/**
 * For photos and logos shown at 40 CSS px or less (table rows, badges, pickers): sharp at 2x up to
 * 48 CSS px, and close to it at 3x for the 32 px the rows use, at about a third of the bytes of the
 * default 256 px copy.
 */
export const SMALL_IMAGE_WIDTH = 96

// Photos and logos are Leaguepedia uploads on Fandom's CDN, often 500 KB+ originals shown at 36px.
// They are served resized from the site's own origin (server/image-proxy.ts), which saves both the
// bytes and a connection to another host; see fandomImageUrl.
export function getPlayerImage(photo: string | null | undefined, width = DEFAULT_IMAGE_WIDTH): string {
    if (!photo) return GHOST_PLAYER_IMAGE_URL
    return fandomImageUrl(photo, width)
}

export function getTeamLogo(logo: string | null, width = DEFAULT_IMAGE_WIDTH): string {
    if (!logo) return ''
    return fandomImageUrl(logo, width)
}

// The hero photo is the player page's largest paint. The web server preloads this same URL
// with the HTML, so both must build it here or the browser downloads it twice.
export function getPlayerHeroImage(photo: string | null): string {
    return getPlayerImage(photo, HERO_IMAGE_WIDTH)
}

// The splash is the champion page's largest paint; the web server preloads this same URL.
export function getChampionSplash(championId: string): string {
    return championSplashUrl(championId)
}

export function getRankImage(rank: string | null): string {
    const tier = rank?.split(' ')[0]?.toLowerCase() ?? ''
    return `/ranks/${isRankTier(tier) ? tier : 'unranked'}.webp`
}
