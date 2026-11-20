import type { ChangeEvent, RefObject } from 'react'
import { Button, Input, Label, TextField } from '@heroui/react'
import { Upload } from 'lucide-react'
import { adminApi, api } from '@/lib/api.ts'
import { getPlayerImage, getTeamLogo } from '@/lib/utils.ts'
import {
    DashboardError,
    DashboardModal,
    dashboardHelperClass,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import type { PlayerFormState, SetPlayerField } from '@/pages/dashboard/players-form.ts'
import { PlayerSocialLinksField } from '@/pages/dashboard/players-social-links-field.tsx'

const ROLE_OPTIONS = ['TOP', 'JUNGLE', 'MID', 'BOT', 'SUPPORT', 'COACH', 'ANALYST', 'MANAGER', 'OWNER', 'STREAMER', 'CASTER', 'SUBSTITUTE']

interface PlayerEditorModalProps {
    isOpen: boolean
    isEditing: boolean
    form: PlayerFormState
    setField: SetPlayerField
    isSubmitting: boolean
    isUploading: boolean
    actionError: string
    onClose: () => void
    onSave: () => Promise<void>
    fileInputRef: RefObject<HTMLInputElement | null>
    onUploadClick: () => void
    onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
}

export function PlayerEditorModal({
    isOpen,
    isEditing,
    form,
    setField,
    isSubmitting,
    isUploading,
    actionError,
    onClose,
    onSave,
    fileInputRef,
    onUploadClick,
    onFileChange,
}: PlayerEditorModalProps) {
    return (
        <DashboardModal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditing ? 'Edit Manual Player' : 'Add Manual Player'}
            description="Manual players are edited here. Leaguepedia records are read-only."
            size="xl"
            footer={
                <>
                    <Button variant="ghost" className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        type="submit"
                        form="manual-player-form"
                        isPending={isSubmitting}
                    >
                        {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Player'}
                    </Button>
                </>
            }
        >
            <form
                id="manual-player-form"
                className="space-y-4"
                onSubmit={(event) => {
                    event.preventDefault()
                    // onSave reports its own failures through actionError.
                    void onSave()
                }}
            >
                <div className="grid gap-4 lg:grid-cols-2">
                    <TextField isRequired value={form.rosterName} onChange={(value) => setField('rosterName', value)} className="gap-2">
                        <Label className={dashboardLabelClass}>Roster Name</Label>
                        <Input className={dashboardInputClass} />
                    </TextField>
                    <TextField value={form.realName} onChange={(value) => setField('realName', value)} className="gap-2">
                        <Label className={dashboardLabelClass}>Real Name</Label>
                        <Input className={dashboardInputClass} />
                    </TextField>
                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>Role</label>
                        <AsyncSelect
                            queryKey={['admin', 'options', 'manual-player-role']}
                            aria-label="Role"
                            placeholder="Select role"
                            value={form.role || null}
                            selectedOptions={form.role ? [{ value: form.role, label: form.role }] : []}
                            onChange={(value) => setField('role', typeof value === 'string' ? value : '')}
                            loadOptions={async ({ search }) => {
                                const filtered = ROLE_OPTIONS.filter((role) => role.toLowerCase().includes(search.toLowerCase())).map(
                                    (role) => ({
                                        value: role,
                                        label: role,
                                    }),
                                )
                                return filtered
                            }}
                        />
                    </div>
                    <TextField type="date" value={form.birthdate} onChange={(value) => setField('birthdate', value)} className="gap-2">
                        <Label className={dashboardLabelClass}>Birthdate</Label>
                        <Input className={dashboardInputClass} />
                    </TextField>
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>Team</label>
                        <AsyncSelect
                            queryKey={['admin', 'options', 'manual-player-team']}
                            aria-label="Team"
                            placeholder="Search team..."
                            value={form.teamId}
                            selectedOptions={form.teamOption ? [form.teamOption] : []}
                            onChange={(value, option) => {
                                setField('teamId', typeof value === 'string' ? value : null)
                                setField('teamOption', !Array.isArray(option) ? (option ?? null) : null)
                            }}
                            loadOptions={async ({ search: term, page, limit }) => {
                                const result = await api.teams({ search: term || undefined, page, limit })
                                return {
                                    data: result.data.map((team) => ({
                                        value: String(team.id),
                                        label: team.name,
                                        imageUrl: getTeamLogo(team.logo),
                                    })),
                                    meta: { page: result.meta.page, hasNextPage: result.meta.hasNextPage },
                                }
                            }}
                        />
                    </div>
                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>Photo</label>
                        <div className={`${dashboardInsetCardClass} flex items-center gap-3 p-3`}>
                            <img src={getPlayerImage(form.photo || null)} alt="Preview" className="h-14 w-14 rounded-xl object-cover" />
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        variant="secondary"
                                        onPress={onUploadClick}
                                        className="h-10 gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors data-[hovered=true]:bg-pb-graymid data-[hovered=true]:text-white"
                                    >
                                        <Upload className="h-4 w-4" />
                                        {isUploading ? 'Uploading...' : 'Upload'}
                                    </Button>
                                    {form.photo && (
                                        <Button
                                            variant="danger-soft"
                                            onPress={() => setField('photo', '')}
                                            className="h-10 gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 text-sm font-semibold text-red-300 transition-colors data-[hovered=true]:bg-red-500/15"
                                        >
                                            Remove
                                        </Button>
                                    )}
                                </div>
                            </div>
                            {/* The kit has no file picker; the Upload button above opens this hidden native one. */}
                            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onFileChange} />
                        </div>
                    </div>
                </div>

                <div className="space-y-2">
                    <label className={dashboardLabelClass}>Summoners</label>
                    <AsyncSelect
                        queryKey={['admin', 'options', 'manual-player-summoners']}
                        aria-label="Summoners"
                        placeholder="Search summoners..."
                        value={form.summonerIds}
                        multiple
                        selectedOptions={form.summonerOptions}
                        onChange={(value, option) => {
                            setField('summonerIds', Array.isArray(value) ? value : [])
                            setField('summonerOptions', Array.isArray(option) ? option : [])
                        }}
                        loadOptions={async ({ search: term, page, limit }) => {
                            const result = await adminApi.getSummoners({ page, limit, search: term || undefined })
                            return {
                                data: result.data.map((summoner) => ({
                                    value: summoner.id,
                                    label: `${summoner.gameName}#${summoner.tagLine}`,
                                    subtitle: summoner.player
                                        ? `Assigned to ${summoner.player.rosterName ?? summoner.player.slug}`
                                        : summoner.region,
                                })),
                                meta: {
                                    page: result?.pagination?.page ?? page,
                                    hasNextPage: (result?.pagination?.page ?? page) < (result?.pagination?.totalPages ?? page),
                                },
                            }
                        }}
                    />
                    <p className={dashboardHelperClass}>Selecting a summoner here reassigns it to this manual player.</p>
                </div>

                <div className="space-y-2">
                    <label className={dashboardLabelClass}>Nationalities</label>
                    <AsyncSelect
                        queryKey={['admin', 'options', 'manual-player-nationalities']}
                        aria-label="Nationalities"
                        placeholder="Select nationalities"
                        value={form.nationalities
                            .split(',')
                            .map((value) => value.trim())
                            .filter(Boolean)}
                        multiple
                        selectedOptions={form.nationalities
                            .split(',')
                            .map((value) => value.trim())
                            .filter(Boolean)
                            .map((code) => ({ value: code, label: code }))}
                        onChange={(value) => {
                            const next = Array.isArray(value) ? value : value ? [value] : []
                            setField('nationalities', next.join(', '))
                        }}
                        loadOptions={async ({ search, page, limit }) => {
                            const result = await api.countries({ search, page, limit })
                            // Without a search the API returns every country at once, not a page.
                            const countries = Array.isArray(result) ? result : result.data
                            return {
                                data: countries.map((country) => ({
                                    value: country.code,
                                    label: country.name,
                                    subtitle: country.code,
                                    imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png`,
                                })),
                                meta: Array.isArray(result)
                                    ? { page: 1, hasNextPage: false }
                                    : { page: result.meta.page, hasNextPage: result.meta.hasNextPage },
                            }
                        }}
                    />
                </div>

                <PlayerSocialLinksField socialLinks={form.socialLinks} onChange={(socialLinks) => setField('socialLinks', socialLinks)} />

                <DashboardError message={actionError} />
            </form>
        </DashboardModal>
    )
}
