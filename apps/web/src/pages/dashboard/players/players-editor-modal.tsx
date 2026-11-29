import type { ChangeEvent, RefObject } from 'react'

import { Button, Input, Label, TextField } from '@heroui/react'
import { Upload } from 'lucide-react'

import type {
    PlayerFormState,
    SetPlayerField,
} from '@/pages/dashboard/players/players-form.ts'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import {
    DashboardError,
    dashboardHelperClass,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
    DashboardModal,
} from '@/features/dashboard/dashboard-ui.tsx'
import { adminApi } from '@/lib/admin-api.ts'
import { api } from '@/lib/api.ts'
import { getPlayerImage, getTeamLogo } from '@/lib/images.ts'
import { PlayerSocialLinksField } from '@/pages/dashboard/players/players-social-links-field.tsx'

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

interface PlayerEditorModalProps {
    actionError: string
    fileInputRef: RefObject<HTMLInputElement | null>
    form: PlayerFormState
    isEditing: boolean
    isOpen: boolean
    isSubmitting: boolean
    isUploading: boolean
    onClose: () => void
    onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
    onSave: () => Promise<void>
    onUploadClick: () => void
    setField: SetPlayerField
}

export function PlayerEditorModal({
    actionError,
    fileInputRef,
    form,
    isEditing,
    isOpen,
    isSubmitting,
    isUploading,
    onClose,
    onFileChange,
    onSave,
    onUploadClick,
    setField,
}: PlayerEditorModalProps) {
    return (
        <DashboardModal
            description="Manual players are edited here. Leaguepedia records are read-only."
            footer={
                <>
                    <Button
                        className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60"
                        onPress={onClose}
                        variant="ghost">
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        form="manual-player-form"
                        isPending={isSubmitting}
                        type="submit">
                        {isSubmitting
                            ? 'Saving...'
                            : isEditing
                              ? 'Save Changes'
                              : 'Create Player'}
                    </Button>
                </>
            }
            isOpen={isOpen}
            onClose={onClose}
            size="xl"
            title={isEditing ? 'Edit Manual Player' : 'Add Manual Player'}>
            <form
                className="space-y-4"
                id="manual-player-form"
                onSubmit={event => {
                    event.preventDefault()

                    void onSave()
                }}>
                <div className="grid gap-4 lg:grid-cols-2">
                    <TextField
                        className="gap-2"
                        isRequired
                        onChange={value => {
                            setField('rosterName', value)
                        }}
                        value={form.rosterName}>
                        <Label className={dashboardLabelClass}>
                            Roster Name
                        </Label>
                        <Input className={dashboardInputClass} />
                    </TextField>
                    <TextField
                        className="gap-2"
                        onChange={value => {
                            setField('realName', value)
                        }}
                        value={form.realName}>
                        <Label className={dashboardLabelClass}>Real Name</Label>
                        <Input className={dashboardInputClass} />
                    </TextField>
                    <div className="space-y-2">
                        <span className={dashboardLabelClass}>Role</span>
                        <AsyncSelect
                            aria-label="Role"
                            loadOptions={({ search }) => {
                                const filtered = ROLE_OPTIONS.filter(role =>
                                    role
                                        .toLowerCase()
                                        .includes(search.toLowerCase())
                                ).map(role => ({
                                    label: role,
                                    value: role,
                                }))
                                return filtered
                            }}
                            onChange={value => {
                                setField(
                                    'role',
                                    typeof value === 'string' ? value : ''
                                )
                            }}
                            placeholder="Select role"
                            queryKey={[
                                'admin',
                                'options',
                                'manual-player-role',
                            ]}
                            selectedOptions={
                                form.role
                                    ? [{ label: form.role, value: form.role }]
                                    : []
                            }
                            value={form.role || null}
                        />
                    </div>
                    <TextField
                        className="gap-2"
                        onChange={value => {
                            setField('birthdate', value)
                        }}
                        type="date"
                        value={form.birthdate}>
                        <Label className={dashboardLabelClass}>Birthdate</Label>
                        <Input className={dashboardInputClass} />
                    </TextField>
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                    <div className="space-y-2">
                        <span className={dashboardLabelClass}>Team</span>
                        <AsyncSelect
                            aria-label="Team"
                            loadOptions={async ({
                                limit,
                                page,
                                search: term,
                            }) => {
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
                                setField(
                                    'teamId',
                                    typeof value === 'string' ? value : null
                                )
                                setField(
                                    'teamOption',
                                    !Array.isArray(option)
                                        ? (option ?? null)
                                        : null
                                )
                            }}
                            placeholder="Search team..."
                            queryKey={[
                                'admin',
                                'options',
                                'manual-player-team',
                            ]}
                            selectedOptions={
                                form.teamOption ? [form.teamOption] : []
                            }
                            value={form.teamId}
                        />
                    </div>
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
                                        className="h-10 gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors data-[hovered=true]:bg-pb-graymid data-[hovered=true]:text-white"
                                        onPress={onUploadClick}
                                        variant="secondary">
                                        <Upload className="h-4 w-4" />
                                        {isUploading
                                            ? 'Uploading...'
                                            : 'Upload'}
                                    </Button>
                                    {form.photo && (
                                        <Button
                                            className="h-10 gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 text-sm font-semibold text-red-300 transition-colors data-[hovered=true]:bg-red-500/15"
                                            onPress={() => {
                                                setField('photo', '')
                                            }}
                                            variant="danger-soft">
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
                </div>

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
                            setField(
                                'puuids',
                                Array.isArray(value) ? value : []
                            )
                            setField(
                                'summonerOptions',
                                Array.isArray(option) ? option : []
                            )
                        }}
                        placeholder="Search summoners..."
                        queryKey={[
                            'admin',
                            'options',
                            'manual-player-summoners',
                        ]}
                        selectedOptions={form.summonerOptions}
                        value={form.puuids}
                    />
                    <p className={dashboardHelperClass}>
                        Selecting a summoner here reassigns it to this manual
                        player.
                    </p>
                </div>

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
                        queryKey={[
                            'admin',
                            'options',
                            'manual-player-nationalities',
                        ]}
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

                <PlayerSocialLinksField
                    onChange={socialLinks => {
                        setField('socialLinks', socialLinks)
                    }}
                    socialLinks={form.socialLinks}
                />

                <DashboardError message={actionError} />
            </form>
        </DashboardModal>
    )
}
