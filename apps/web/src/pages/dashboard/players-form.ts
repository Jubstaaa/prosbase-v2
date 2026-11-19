import type { AsyncSelectOption } from '@/components/async-select.tsx'
import { getTeamLogo } from '@/lib/utils.ts'
import type { ManualPlayer } from '@/pages/dashboard/players.types.ts'

export interface PlayerFormState {
    rosterName: string
    realName: string
    role: string
    birthdate: string
    teamId: string | null
    teamOption: AsyncSelectOption | null
    photo: string
    nationalities: string
    summonerIds: string[]
    summonerOptions: AsyncSelectOption[]
    socialLinks: Array<{ platform: string; link: string }>
}

export type SetPlayerField = <K extends keyof PlayerFormState>(key: K, value: PlayerFormState[K]) => void

export function createEmptyFormState(): PlayerFormState {
    return {
        rosterName: '',
        realName: '',
        role: '',
        birthdate: '',
        teamId: null,
        teamOption: null,
        photo: '',
        nationalities: '',
        summonerIds: [],
        summonerOptions: [],
        socialLinks: [{ platform: '', link: '' }],
    }
}

export function mapPlayerToFormState(player: ManualPlayer): PlayerFormState {
    return {
        rosterName: player.rosterName ?? '',
        realName: player.realName ?? '',
        role: player.role ?? '',
        birthdate: player.birthdate ?? '',
        teamId: player.team ? String(player.team.id) : null,
        teamOption: player.team
            ? {
                  value: String(player.team.id),
                  label: player.team.name,
                  imageUrl: getTeamLogo(player.team.logo),
              }
            : null,
        photo: player.photo ?? '',
        nationalities: player.nationalities.map((entry) => entry.countryCode).join(', '),
        summonerIds: player.summoners.map((entry) => entry.id),
        summonerOptions: player.summoners.map((entry) => ({
            value: entry.id,
            label: `${entry.gameName}#${entry.tagLine}`,
            subtitle: entry.region,
        })),
        socialLinks:
            player.socialLinks.length > 0
                ? player.socialLinks.map((entry) => ({ platform: entry.platform, link: entry.link }))
                : [{ platform: '', link: '' }],
    }
}
