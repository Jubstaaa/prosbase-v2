import { createDdragon } from '@lolmath/ddragon'
import { isRankTier } from './rank-tiers.ts'

export const CDN_URL = 'https://prosbasev2.fra1.cdn.digitaloceanspaces.com'

const GHOST_PLAYER_IMAGE_URL = 'https://prosbasev2.fra1.digitaloceanspaces.com/system/ghost-player.webp'

const FANDOM_IMAGE_HOST = 'static.wikia.nocookie.net'
const DEFAULT_IMAGE_WIDTH = 256

// Photos and logos are Leaguepedia uploads on Fandom's CDN, often 500 KB+ originals shown
// at 36px. Fandom serves a resized copy through its own URL scheme, which cuts that ~100x.
function fandomThumbnail(url: string, width: number): string {
    if (!URL.canParse(url)) return url
    const parsed = new URL(url)
    if (parsed.hostname !== FANDOM_IMAGE_HOST || parsed.pathname.includes('/scale-to-width')) return url

    const revision = parsed.pathname.endsWith('/revision/latest') ? '' : '/revision/latest'
    parsed.pathname = `${parsed.pathname}${revision}/scale-to-width-down/${width}`
    return parsed.toString()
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
    return getPlayerImage(photo, 640)
}

// Splash art has no Data Dragon version in its URL, so this needs neither the version lookup nor
// ddragon.ts's query code, and the web server preloads the same URL the champion page shows.
const splashImages = createDdragon({ language: 'en_US' }).images

export function getChampionSplash(championId: string): string {
    return splashImages.splash(championId, 0)
}

export function getRankImage(rank: string | null): string {
    const tier = rank?.split(' ')[0]?.toLowerCase() ?? ''
    return `/ranks/${isRankTier(tier) ? tier : 'unranked'}.webp`
}
