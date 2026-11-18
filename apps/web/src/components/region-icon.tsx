const REGION_CODES = new Set([
    'LAS',
    'GL',
    'PH',
    'EUNE',
    'TH',
    'RU',
    'LAN',
    'ALL',
    'KR',
    'GLOBAL',
    'SG',
    'NA',
    'ME',
    'EUN',
    'EUW',
    'OCE',
    'SN',
    'TW',
    'JP',
    'BR',
    'TR',
    'VN',
])

interface RegionIconProps {
    region?: string | null
    className?: string
}

export function RegionIcon({ region, className }: RegionIconProps) {
    const code = (region ?? '').toUpperCase()
    if (!REGION_CODES.has(code)) return null
    return <img src={`/regions/${code}.svg`} alt={code} className={className} />
}
