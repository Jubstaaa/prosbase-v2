import type { AsyncSelectOption } from '@/components/async-select.tsx'
import { getTeamLogo, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import type { ManualPlayer } from '@/pages/dashboard/players/players.types.ts'

export interface PlayerFormState {
    rosterName: string
    realName: string
    role: string
    birthdate: string
    teamId: string | null
    teamOption: AsyncSelectOption | null
    photo: string
    nationalities: string
    puuids: string[]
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
        puuids: [],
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
                  imageUrl: getTeamLogo(player.team.logo, SMALL_IMAGE_WIDTH),
              }
            : null,
        photo: player.photo ?? '',
        nationalities: player.nationalities.map((entry) => entry.countryCode).join(', '),
        puuids: player.summoners.map((entry) => entry.puuid),
        summonerOptions: player.summoners.map((entry) => ({
            value: entry.puuid,
            label: `${entry.gameName}#${entry.tagLine}`,
            subtitle: entry.region,
        })),
        socialLinks:
            player.socialLinks.length > 0
                ? player.socialLinks.map((entry) => ({ platform: entry.platform, link: entry.link }))
                : [{ platform: '', link: '' }],
    }
}
