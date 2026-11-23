import { createDdragon } from '@lolmath/ddragon'
import { championSplashPath, fandomImagePath, HERO_IMAGE_WIDTH } from './image-proxy-paths.ts'
import { isRankTier } from './rank-tiers.ts'

export const CDN_URL = 'https://prosbasev2.fra1.cdn.digitaloceanspaces.com'

const GHOST_PLAYER_IMAGE_URL = 'https://prosbasev2.fra1.digitaloceanspaces.com/system/ghost-player.webp'

const DEFAULT_IMAGE_WIDTH = 256

// Photos and logos are Leaguepedia uploads on Fandom's CDN, often 500 KB+ originals shown at 36px.
// The site serves Fandom's resized copy under its own origin (server/image-proxy.ts), which saves
// both the bytes and a connection to another host. Other hosts' images are used as they are.
function fandomThumbnail(url: string, width: number): string {
    return fandomImagePath(url, width) ?? url
}

export function getPlayerImage(photo: string | null | undefined, width = DEFAULT_IMAGE_WIDTH): string {
    if (!photo) return GHOST_PLAYER_IMAGE_URL
    return fandomThumbnail(photo, width)
}

export function getTeamLogo(logo: string | null, width = DEFAULT_IMAGE_WIDTH): string {
    if (!logo) return ''
    return fandomThumbnail(logo, width)
}

// The hero photo is the player page's largest paint. The web server preloads this same URL
// with the HTML, so both must build it here or the browser downloads it twice.
export function getPlayerHeroImage(photo: string | null): string {
    return getPlayerImage(photo, HERO_IMAGE_WIDTH)
}

// The splash is the champion page's largest paint; served from the site it is a ~1280px WebP
// instead of Data Dragon's full JPEG. A champion newer than champion-icon-ids.json still gets
// Data Dragon's unversioned URL, which needs no version lookup either.
const splashImages = createDdragon({ language: 'en_US' }).images

export function getChampionSplash(championId: string): string {
    return championSplashPath(championId) ?? splashImages.splash(championId, 0)
}

export function getRankImage(rank: string | null): string {
    const tier = rank?.split(' ')[0]?.toLowerCase() ?? ''
    return `/ranks/${isRankTier(tier) ? tier : 'unranked'}.webp`
}
