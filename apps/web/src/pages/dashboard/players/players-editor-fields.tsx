import type { ChangeEvent, RefObject } from 'react'

import { Upload } from 'lucide-react'

import type {
    PlayerFormState,
    SetPlayerField,
} from '@/pages/dashboard/players/players-form.ts'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Field, FieldLabel } from '@/components/ui/field.tsx'
import { Input } from '@/components/ui/input.tsx'
import {
    dashboardHelperClass,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/features/dashboard/dashboard-ui.tsx'
import { adminApi } from '@/lib/admin-api.ts'
import { api } from '@/lib/api.ts'
import { getPlayerImage, getTeamLogo } from '@/lib/images.ts'

const ROLE_OPTIONS = [
    'TOP',
    'JUNGLE',
    'MID',
    'BOT',
    'SUPPORT',
    'COACH',
    'ANALYST',
    'MANAGER',
    'OWNER',
    'STREAMER',
    'CASTER',
    'SUBSTITUTE',
]

type TextFieldKey = 'birthdate' | 'realName' | 'rosterName'

export function NationalitiesField({
    form,
    setField,
}: {
    form: PlayerFormState
    setField: SetPlayerField
}) {
    return (
        <div className="space-y-2">
            <span className={dashboardLabelClass}>Nationalities</span>
            <AsyncSelect
                aria-label="Nationalities"
                loadOptions={async ({ limit, page, search }) => {
                    const result = await api.countries({
                        limit,
                        page,
                        search,
                    })
                    return {
                        data: result.data.map(country => ({
                            imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png`,
                            label: country.name,
                            subtitle: country.code,
                            value: country.code,
                        })),
                        meta: {
                            hasNextPage: result.meta.hasNextPage,
                            page: result.meta.page,
                        },
                    }
                }}
                multiple
                onChange={value => {
                    const next = Array.isArray(value)
                        ? value
                        : value
                          ? [value]
                          : []
                    setField('nationalities', next.join(', '))
                }}
                placeholder="Select nationalities"
                queryKey={['admin', 'options', 'manual-player-nationalities']}
                selectedOptions={form.nationalities
                    .split(',')
                    .map(value => value.trim())
                    .filter(Boolean)
                    .map(code => ({ label: code, value: code }))}
                value={form.nationalities
                    .split(',')
                    .map(value => value.trim())
                    .filter(Boolean)}
            />
        </div>
    )
}

export function PhotoField({
    fileInputRef,
    form,
    isUploading,
    onFileChange,
    onUploadClick,
    setField,
}: {
    fileInputRef: RefObject<HTMLInputElement | null>
    form: PlayerFormState
    isUploading: boolean
    onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
    onUploadClick: () => void
    setField: SetPlayerField
}) {
    return (
        <div className="space-y-2">
            <span className={dashboardLabelClass}>Photo</span>
            <div
                className={`${dashboardInsetCardClass} flex items-center gap-3 p-3`}>
                <img
                    alt="Preview"
                    className="h-14 w-14 rounded-xl object-cover"
                    src={getPlayerImage(form.photo || null)}
                />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            className="h-10 gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:bg-pb-graymid hover:text-white"
                            onClick={onUploadClick}
                            type="button"
                            variant="secondary">
                            <Upload className="h-4 w-4" />
                            {isUploading ? 'Uploading...' : 'Upload'}
                        </Button>
                        {form.photo && (
                            <Button
                                className="h-10 gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/15"
                                onClick={() => {
                                    setField('photo', '')
                                }}
                                type="button"
                                variant="destructive">
                                Remove
                            </Button>
                        )}
                    </div>
                </div>
                <input
                    accept="image/*"
                    className="hidden"
                    onChange={onFileChange}
                    ref={fileInputRef}
                    type="file"
                />
            </div>
        </div>
    )
}

export function RoleField({
    form,
    setField,
}: {
    form: PlayerFormState
    setField: SetPlayerField
}) {
    return (
        <div className="space-y-2">
            <span className={dashboardLabelClass}>Role</span>
            <AsyncSelect
                aria-label="Role"
                loadOptions={({ search }) => {
                    const filtered = ROLE_OPTIONS.filter(role =>
                        role.toLowerCase().includes(search.toLowerCase())
                    ).map(role => ({
                        label: role,
                        value: role,
                    }))
                    return filtered
                }}
                onChange={value => {
                    setField('role', typeof value === 'string' ? value : '')
                }}
                placeholder="Select role"
                queryKey={['admin', 'options', 'manual-player-role']}
                selectedOptions={
                    form.role ? [{ label: form.role, value: form.role }] : []
                }
                value={form.role || null}
            />
        </div>
    )
}

export function SummonersField({
    form,
    setField,
}: {
    form: PlayerFormState
    setField: SetPlayerField
}) {
    return (
        <div className="space-y-2">
            <span className={dashboardLabelClass}>Summoners</span>
            <AsyncSelect
                aria-label="Summoners"
                loadOptions={async ({ limit, page, search: term }) => {
                    const result = await adminApi.getSummoners({
                        limit,
                        page,
                        search: term || undefined,
                    })
                    return {
                        data: result.data.map(summoner => ({
                            label: `${summoner.gameName}#${summoner.tagLine}`,
                            subtitle: summoner.player
                                ? `Assigned to ${summoner.player.rosterName ?? summoner.player.slug}`
                                : summoner.region,
                            value: summoner.puuid,
                        })),
                        meta: {
                            hasNextPage: result.meta.hasNextPage,
                            page: result.meta.page,
                        },
                    }
                }}
                multiple
                onChange={(value, option) => {
                    setField('puuids', Array.isArray(value) ? value : [])
                    setField(
                        'summonerOptions',
                        Array.isArray(option) ? option : []
                    )
                }}
                placeholder="Search summoners..."
                queryKey={['admin', 'options', 'manual-player-summoners']}
                selectedOptions={form.summonerOptions}
                value={form.puuids}
            />
            <p className={dashboardHelperClass}>
                Selecting a summoner here reassigns it to this manual player.
            </p>
        </div>
    )
}

export function TeamField({
    form,
    setField,
}: {
    form: PlayerFormState
    setField: SetPlayerField
}) {
    return (
        <div className="space-y-2">
            <span className={dashboardLabelClass}>Team</span>
            <AsyncSelect
                aria-label="Team"
                loadOptions={async ({ limit, page, search: term }) => {
                    const result = await api.teams({
                        limit,
                        page,
                        search: term || undefined,
                    })
                    return {
                        data: result.data.map(team => ({
                            imageUrl: getTeamLogo(team.logo),
                            label: team.name,
                            value: String(team.id),
                        })),
                        meta: {
                            hasNextPage: result.meta.hasNextPage,
                            page: result.meta.page,
                        },
                    }
                }}
                onChange={(value, option) => {
                    setField('teamId', typeof value === 'string' ? value : null)
                    setField(
                        'teamOption',
                        !Array.isArray(option) ? (option ?? null) : null
                    )
                }}
                placeholder="Search team..."
                queryKey={['admin', 'options', 'manual-player-team']}
                selectedOptions={form.teamOption ? [form.teamOption] : []}
                value={form.teamId}
            />
        </div>
    )
}

export function TextInputField({
    field,
    form,
    label,
    required = false,
    setField,
    type = 'text',
}: {
    field: TextFieldKey
    form: PlayerFormState
    label: string
    required?: boolean
    setField: SetPlayerField
    type?: 'date' | 'text'
}) {
    const id = `player-${field}`

    return (
        <Field className="gap-2">
            <FieldLabel className={dashboardLabelClass} htmlFor={id}>
                {label}
            </FieldLabel>
            <Input
                className={dashboardInputClass}
                id={id}
                onChange={e => {
                    setField(field, e.target.value)
                }}
                required={required}
                type={type}
                value={form[field]}
            />
        </Field>
    )
}
