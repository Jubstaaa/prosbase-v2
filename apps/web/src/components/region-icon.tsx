const REGION_CODES = new Set([
    'ALL',
    'BR',
    'EUN',
    'EUNE',
    'EUW',
    'GL',
    'GLOBAL',
    'JP',
    'KR',
    'LAN',
    'LAS',
    'ME',
    'NA',
    'OCE',
    'PH',
    'RU',
    'SG',
    'SN',
    'TH',
    'TR',
    'TW',
    'VN',
])

interface RegionIconProps {
    alt?: string
    className?: string
    region?: null | string
}

export function RegionIcon({ alt, className, region }: RegionIconProps) {
    const code = (region ?? '').toUpperCase()
    if (!REGION_CODES.has(code)) return null
    return (
        <img
            alt={alt ?? code}
            className={className}
            src={`/regions/${code}.svg`}
        />
    )
}
