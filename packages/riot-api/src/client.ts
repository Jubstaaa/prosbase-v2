import { LolApi, RiotApi, Constants } from 'twisted'

const { Regions, RegionGroups, regionToRegionGroup, regionToRegionGroupForAccountAPI } = Constants

type TwistedRegion = (typeof Regions)[keyof typeof Regions]

const REGION_MAP: Record<string, TwistedRegion> = {
    br1: Regions.BRAZIL,
    BR: Regions.BRAZIL,
    eun1: Regions.EU_EAST,
    EUNE: Regions.EU_EAST,
    euw1: Regions.EU_WEST,
    EUW: Regions.EU_WEST,
    jp1: Regions.JAPAN,
    JP: Regions.JAPAN,
    kr: Regions.KOREA,
    KR: Regions.KOREA,
    la1: Regions.LAT_NORTH,
    LAN: Regions.LAT_NORTH,
    la2: Regions.LAT_SOUTH,
    LAS: Regions.LAT_SOUTH,
    na1: Regions.AMERICA_NORTH,
    NA: Regions.AMERICA_NORTH,
    oc1: Regions.OCEANIA,
    OCE: Regions.OCEANIA,
    ru: Regions.RUSSIA,
    RU: Regions.RUSSIA,
    tr1: Regions.TURKEY,
    TR: Regions.TURKEY,
    vn2: Regions.VIETNAM,
    VN: Regions.VIETNAM,
    tw2: Regions.TAIWAN,
    TW: Regions.TAIWAN,
    sg2: Regions.SINGAPORE,
    SG: Regions.SINGAPORE,
    ph2: Regions.SINGAPORE,
    PH: Regions.SINGAPORE,
    th2: Regions.SINGAPORE,
    TH: Regions.SINGAPORE,
    me1: Regions.MIDDLE_EAST,
    ME: Regions.MIDDLE_EAST,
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
        })
    }
    return _lolApi
}

export function getRiotApi(): RiotApi {
    if (!_riotApi) {
        _riotApi = new RiotApi({ key: getApiKey() })
    }
    return _riotApi
}

const REGION_BY_KEY = new Map(Object.entries(REGION_MAP).map(([key, region]) => [key.toLowerCase(), region]))

// No fallback: a region we do not know must fail here, not quietly query another server.
export function toRegion(region: string) {
    const mapped = REGION_BY_KEY.get(region.toLowerCase())
    if (!mapped) throw new Error(`Unknown Riot region "${region}"`)
    return mapped
}

export function toRegionGroup(region: string) {
    return regionToRegionGroup(toRegion(region))
}

export function toAccountRegionGroup(region: string) {
    return regionToRegionGroupForAccountAPI(toRegion(region))
}
