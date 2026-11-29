import { Button } from '@heroui/react'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import type { ProfileRequestInput } from '@/lib/api.ts'

import {
    OptionSelect,
    type SelectOption,
} from '@/components/filters/option-select.tsx'
import {
    dashboardHelperClass,
    dashboardInputClass,
    dashboardLabelClass,
} from '@/features/dashboard/dashboard-ui.tsx'
import { api } from '@/lib/api.ts'
import { roleLabel } from '@/lib/format.ts'

type ProfileRole = NonNullable<ProfileRequestInput['role']>
type ProfileTextField = Exclude<keyof ProfileRequestInput, 'role'>

const PROFILE_ROLES: readonly ProfileRole[] = [
    'TOP',
    'JUNGLE',
    'MIDDLE',
    'BOTTOM',
    'UTILITY',
]

const ROLE_OPTIONS: SelectOption<ProfileRole>[] = PROFILE_ROLES.map(role => ({
    label: roleLabel(role),
    value: role,
}))

const textareaClass = `${dashboardInputClass} h-auto min-h-24 resize-y py-2.5`

export function CreateProfilePage() {
    const [searchParams] = useSearchParams()
    const [form, setForm] = useState<ProfileRequestInput>(() => ({
        discord: '',
        ghostName: searchParams.get('ghost_name') ?? '',
        note: '',
        role: undefined,
        rosterName: '',
        socialLinks: '',
    }))

    const submit = useMutation({ mutationFn: api.createProfileRequest })

    const setField = (key: ProfileTextField, value: string) => {
        setForm(current => ({ ...current, [key]: value }))
    }

    return (
        <div className="flex flex-col gap-8 w-full max-w-4xl mx-auto min-h-[80vh]">
            <div className="flex flex-col gap-2 px-4">
                <h1 className="text-3xl font-black italic text-white uppercase tracking-tighter">
                    Submit{' '}
                    <span className="text-brand-500">Player Profile</span>
                </h1>
                <p className="text-pb-white/50 font-bold uppercase tracking-widest text-xs italic">
                    Help us identify high ELO summoners and build the database
                </p>
            </div>

            <div className="bg-pb-graymid rounded-[40px] p-6 lg:p-10 border border-white/[0.02] shadow-2xl">
                {submit.isSuccess ? (
                    <div className="flex flex-col items-center gap-4 py-12 text-center">
                        <CheckCircle2 className="h-12 w-12 text-brand-500" />
                        <h2 className="text-xl font-black text-white">
                            Thanks, we got it
                        </h2>
                        <p className={dashboardHelperClass}>
                            We will review the request and add the profile once
                            it checks out.
                        </p>
                        <Link
                            className="text-sm font-bold text-brand-500 hover:underline"
                            to="/ghosts">
                            Back to ghosts
                        </Link>
                    </div>
                ) : (
                    <form
                        className="space-y-5"
                        onSubmit={event => {
                            event.preventDefault()
                            submit.mutate(form)
                        }}>
                        <div className="grid gap-5 md:grid-cols-2">
                            <div className="space-y-2">
                                <label
                                    className={dashboardLabelClass}
                                    htmlFor="profile-ghost-name">
                                    Account (Riot ID)
                                </label>
                                <input
                                    className={dashboardInputClass}
                                    id="profile-ghost-name"
                                    maxLength={64}
                                    onChange={e => {
                                        setField('ghostName', e.target.value)
                                    }}
                                    placeholder="Name#TAG"
                                    value={form.ghostName}
                                />
                            </div>
                            <div className="space-y-2">
                                <label
                                    className={dashboardLabelClass}
                                    htmlFor="profile-roster-name">
                                    Player Name
                                </label>
                                <input
                                    className={dashboardInputClass}
                                    id="profile-roster-name"
                                    maxLength={64}
                                    onChange={e => {
                                        setField('rosterName', e.target.value)
                                    }}
                                    placeholder="e.g. Faker"
                                    required
                                    value={form.rosterName}
                                />
                            </div>
                            <div className="space-y-2">
                                <span className={dashboardLabelClass}>
                                    Role
                                </span>
                                <OptionSelect
                                    label="Role"
                                    onChange={role => {
                                        setForm(current => ({
                                            ...current,
                                            role: role ?? undefined,
                                        }))
                                    }}
                                    options={ROLE_OPTIONS}
                                    placeholder="Select role"
                                    value={form.role ?? null}
                                />
                            </div>
                            <div className="space-y-2">
                                <label
                                    className={dashboardLabelClass}
                                    htmlFor="profile-discord">
                                    Discord
                                </label>
                                <input
                                    className={dashboardInputClass}
                                    id="profile-discord"
                                    maxLength={64}
                                    onChange={e => {
                                        setField('discord', e.target.value)
                                    }}
                                    placeholder="Your Discord username"
                                    value={form.discord}
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label
                                className={dashboardLabelClass}
                                htmlFor="profile-social-links">
                                Social Media Links
                            </label>
                            <textarea
                                className={textareaClass}
                                id="profile-social-links"
                                maxLength={1000}
                                onChange={e => {
                                    setField('socialLinks', e.target.value)
                                }}
                                placeholder="Twitter, Twitch, Liquipedia... one per line"
                                value={form.socialLinks}
                            />
                        </div>
                        <div className="space-y-2">
                            <label
                                className={dashboardLabelClass}
                                htmlFor="profile-note">
                                Anything else?
                            </label>
                            <textarea
                                className={textareaClass}
                                id="profile-note"
                                maxLength={1000}
                                onChange={e => {
                                    setField('note', e.target.value)
                                }}
                                placeholder="Team, other accounts, how you know it is them"
                                value={form.note}
                            />
                        </div>

                        {submit.isError && (
                            <p
                                className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300"
                                role="alert">
                                {submit.error.message}
                            </p>
                        )}

                        <div className="flex justify-end">
                            <Button
                                className="h-10 rounded-xl bg-brand-700 px-6 text-sm font-bold text-white"
                                isPending={submit.isPending}
                                type="submit">
                                Submit Profile
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    )
}
