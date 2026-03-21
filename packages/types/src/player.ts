import type { Role, RoleType } from './constants.ts'

export interface Player {
    id: number
    realName: string | null
    rosterName: string | null
    slug: string
    birthdate: Date | null
    role: Role | null
    roleType: RoleType | null
    teamId: number | null
    photo: string | null
    lolfandomLink: string | null
    countryOfBirthId: number | null
    leaguepediaId: number | null
    createdAt: Date
    updatedAt: Date | null
}

export interface Country {
    id: number
    code: string
    name: string
    fullName: string
    continentCode: string
    status: boolean
}

export interface PlayerNationality {
    playerId: number
    countryId: number
}

export interface SocialMediaLink {
    id: number
    platform: string
    link: string
    playerId: number
}

export interface Ghost {
    id: number
    summonerId: number
    teamId: number | null
    playerOld: string | null
    countryId: number | null
    name: string | null
    surname: string | null
    role: string | null
    proof: string | null
    socialMediaAccounts: string | null
    playerId: number | null
}

export interface Stream {
    playerId: number
    isOnline: boolean
    username: string | null
    viewerCount: number
}

export interface NameChangeLog {
    id: number
    oldGameName: string
    oldTagLine: string
    newGameName: string
    newTagLine: string
    summonerId: number
    createdAt: Date | null
}
