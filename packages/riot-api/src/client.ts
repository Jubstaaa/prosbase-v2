import { LolApi, RiotApi, Constants } from 'twisted'
import type { Region } from '@prosbase/types'

const { Regions, RegionGroups, regionToRegionGroup, regionToRegionGroupForAccountAPI } = Constants

const REGION_MAP: Record<string, Constants.Regions> = {
    br1: Regions.BRAZIL, BR: Regions.BRAZIL,
    eun1: Regions.EU_EAST, EUNE: Regions.EU_EAST,
    euw1: Regions.EU_WEST, EUW: Regions.EU_WEST,
    jp1: Regions.JAPAN, JP: Regions.JAPAN,
    kr: Regions.KOREA, KR: Regions.KOREA,
    la1: Regions.LAT_NORTH, LAN: Regions.LAT_NORTH,
    la2: Regions.LAT_SOUTH, LAS: Regions.LAT_SOUTH,
    na1: Regions.AMERICA_NORTH, NA: Regions.AMERICA_NORTH,
    oc1: Regions.OCEANIA, OCE: Regions.OCEANIA,
    ru: Regions.RUSSIA, RU: Regions.RUSSIA,
    tr1: Regions.TURKEY, TR: Regions.TURKEY,
    vn2: Regions.VIETNAM, VN: Regions.VIETNAM,
    tw2: Regions.TAIWAN, TW: Regions.TAIWAN,
    sg2: Regions.SINGAPORE, SG: Regions.SINGAPORE,
    ph2: Regions.SINGAPORE, PH: Regions.SINGAPORE,
    th2: Regions.SINGAPORE, TH: Regions.SINGAPORE,
    me1: Regions.MIDDLE_EAST, ME: Regions.MIDDLE_EAST,
}

let _lolApi: LolApi | null = null
let _riotApi: RiotApi | null = null

function getApiKey(): string {
    const key = process.env.RIOT_API_KEY
    if (!key) throw new Error('RIOT_API_KEY is not set')
    return key
}

export function getLolApi(): LolApi {
    if (!_lolApi) {
        _lolApi = new LolApi({
            key: getApiKey(),
            rateLimitRetry: true,
            rateLimitRetryAttempts: 1,
            axiosDefaultSettings: { timeout: 15000 },
        })
    }
    return _lolApi
}

export function getRiotApi(): RiotApi {
    if (!_riotApi) {
        _riotApi = new RiotApi({
            key: getApiKey(),
            axiosDefaultSettings: { timeout: 15000 },
        })
    }
    return _riotApi
}

export function toRegion(region: string): Constants.Regions {
    return REGION_MAP[region] ?? Regions.EU_WEST
}

export function toRegionGroup(region: string): Constants.RegionGroups {
    return regionToRegionGroup(toRegion(region))
}

export function toAccountRegionGroup(region: string): Constants.AccountAPIRegionGroups {
    return regionToRegionGroupForAccountAPI(toRegion(region))
}
