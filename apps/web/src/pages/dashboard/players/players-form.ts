import type { AsyncSelectOption } from '@/components/filters/async-select.tsx'
import type { ManualPlayer } from '@/pages/dashboard/players/players.types.ts'

import { getTeamLogo } from '@/lib/images.ts'

export interface PlayerFormState {
    birthdate: string
    nationalities: string
    photo: string
    puuids: string[]
    realName: string
    role: string
    rosterName: string
    socialLinks: { link: string; platform: string }[]
    summonerOptions: AsyncSelectOption[]
    teamId: null | string
    teamOption: AsyncSelectOption | null
}

export type SetPlayerField = <K extends keyof PlayerFormState>(
    key: K,
    value: PlayerFormState[K]
) => void

export function createEmptyFormState(): PlayerFormState {
    return {
        birthdate: '',
        nationalities: '',
        photo: '',
        puuids: [],
        realName: '',
        role: '',
        rosterName: '',
        socialLinks: [{ link: '', platform: '' }],
        summonerOptions: [],
        teamId: null,
        teamOption: null,
    }
}

export function mapPlayerToFormState(player: ManualPlayer): PlayerFormState {
    return {
        birthdate: player.birthdate ?? '',
        nationalities: player.nationalities
            .map(entry => entry.countryCode)
            .join(', '),
        photo: player.photo ?? '',
        puuids: player.summoners.map(entry => entry.puuid),
        realName: player.realName ?? '',
        role: player.role ?? '',
        rosterName: player.rosterName ?? '',
        socialLinks:
            player.socialLinks.length > 0
                ? player.socialLinks.map(entry => ({
                      link: entry.link,
                      platform: entry.platform,
                  }))
                : [{ link: '', platform: '' }],
        summonerOptions: player.summoners.map(entry => ({
            label: `${entry.gameName}#${entry.tagLine}`,
            subtitle: entry.region,
            value: entry.puuid,
        })),
        teamId: player.team ? String(player.team.id) : null,
        teamOption: player.team
            ? {
                  imageUrl: getTeamLogo(player.team.logo),
                  label: player.team.name,
                  value: String(player.team.id),
              }
            : null,
    }
}
