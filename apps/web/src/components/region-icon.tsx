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
    /** Pass '' when the region code is already written next to the icon. */
    alt?: string
}

export function RegionIcon({ region, className, alt }: RegionIconProps) {
    const code = (region ?? '').toUpperCase()
    if (!REGION_CODES.has(code)) return null
    return <img src={`/regions/${code}.svg`} alt={alt ?? code} className={className} />
}
