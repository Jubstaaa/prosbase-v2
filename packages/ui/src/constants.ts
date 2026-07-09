export const COLORS = {
    main: '#101010',
    graydark: '#161616',
    graymid: '#1D1D1D',
    graylight: '#282828',
    grayhover: '#282828',
    green: '#4D9A10',
    red: '#CD3E3E',
    blue: '#1256DB',
    purple: '#AD5CFF',
    purpleHover: '#9E49F1',
    white: '#FAFAFA',
    win: '#4D9A10',
    loss: '#CD3E3E',
} as const

export const RANK_COLORS: Record<string, string> = {
    CHALLENGER: '#F4C874',
    GRANDMASTER: '#CD3E3E',
    MASTER: '#9D48E0',
    DIAMOND: '#576BCE',
    EMERALD: '#0FA86E',
    PLATINUM: '#209999',
    GOLD: '#CD8837',
    SILVER: '#80989D',
    BRONZE: '#8C5134',
    IRON: '#514033',
    UNRANKED: '#666666',
}

export const RANK_TIERS: Record<string, string> = {
    CHALLENGER: 'Challenger',
    GRANDMASTER: 'Grandmaster',
    MASTER: 'Master',
    DIAMOND: 'Diamond',
    EMERALD: 'Emerald',
    PLATINUM: 'Platinum',
    GOLD: 'Gold',
    SILVER: 'Silver',
    BRONZE: 'Bronze',
    IRON: 'Iron',
}

export const TEAM_COLORS = {
    blue: '#1061FF',
    red: '#CD3E3E',
} as const

export const CDN_URL = 'https://prosbasev2.fra1.cdn.digitaloceanspaces.com'

export const GHOST_PLAYER_IMAGE_URL = 'https://prosbasev2.fra1.digitaloceanspaces.com/system/ghost-player.webp'

export const SITE_URL = 'https://prosbase.com'
