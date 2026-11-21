import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { CheckCircle2 } from 'lucide-react'
import { api } from '@/lib/api.ts'
import type { ProfileRequestInput } from '@/lib/api.ts'
import { roleLabel } from '@/lib/format.ts'
import { AsyncSelect } from '@/components/async-select.tsx'
import type { AsyncSelectOption } from '@/components/async-select.tsx'
import { dashboardHelperClass, dashboardInputClass, dashboardLabelClass } from '@/components/dashboard-ui.tsx'

type ProfileRole = NonNullable<ProfileRequestInput['role']>
type ProfileTextField = Exclude<keyof ProfileRequestInput, 'role'>

const PROFILE_ROLES: readonly ProfileRole[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']

const ROLE_OPTIONS: AsyncSelectOption[] = PROFILE_ROLES.map((role) => ({
    value: role,
    label: roleLabel(role),
}))

const textareaClass = `${dashboardInputClass} h-auto min-h-24 resize-y py-2.5`

export function CreateProfilePage() {
    const [searchParams] = useSearchParams()
    const [form, setForm] = useState<ProfileRequestInput>(() => ({
        ghostName: searchParams.get('ghost_name') ?? '',
        rosterName: '',
        role: undefined,
        discord: '',
        socialLinks: '',
        note: '',
    }))

    const submit = useMutation({ mutationFn: api.createProfileRequest })

    const setField = (key: ProfileTextField, value: string) => {
        setForm((current) => ({ ...current, [key]: value }))
    }

    return (
        <div className="flex flex-col gap-8 w-full max-w-4xl mx-auto min-h-[80vh]">
            <div className="flex flex-col gap-2 px-4">
                <h1 className="text-3xl font-black italic text-white uppercase tracking-tighter">
                    Submit <span className="text-brand-500">Player Profile</span>
                </h1>
                <p className="text-pb-white/50 font-bold uppercase tracking-widest text-xs italic">
                    Help us identify high ELO summoners and build the database
                </p>
            </div>

            <div className="bg-pb-graymid rounded-[40px] p-6 lg:p-10 border border-white/[0.02] shadow-2xl">
                {submit.isSuccess ? (
                    <div className="flex flex-col items-center gap-4 py-12 text-center">
                        <CheckCircle2 className="h-12 w-12 text-brand-500" />
                        <h2 className="text-xl font-black text-white">Thanks, we got it</h2>
                        <p className={dashboardHelperClass}>We will review the request and add the profile once it checks out.</p>
                        <Link to="/ghosts" className="text-sm font-bold text-brand-500 hover:underline">
                            Back to ghosts
                        </Link>
                    </div>
                ) : (
                    <form
                        className="space-y-5"
                        onSubmit={(event) => {
                            event.preventDefault()
                            submit.mutate(form)
                        }}
                    >
                        <div className="grid gap-5 md:grid-cols-2">
                            <div className="space-y-2">
                                <label className={dashboardLabelClass} htmlFor="profile-ghost-name">
                                    Account (Riot ID)
                                </label>
                                <input
                                    id="profile-ghost-name"
                                    maxLength={64}
                                    placeholder="Name#TAG"
                                    className={dashboardInputClass}
                                    value={form.ghostName}
                                    onChange={(e) => setField('ghostName', e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className={dashboardLabelClass} htmlFor="profile-roster-name">
                                    Player Name
                                </label>
                                <input
                                    id="profile-roster-name"
                                    required
                                    maxLength={64}
                                    placeholder="e.g. Faker"
                                    className={dashboardInputClass}
                                    value={form.rosterName}
                                    onChange={(e) => setField('rosterName', e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className={dashboardLabelClass}>Role</label>
                                <AsyncSelect
                                    queryKey={['options', 'create-profile-role']}
                                    placeholder="Select role"
                                    value={form.role ?? null}
                                    selectedOptions={ROLE_OPTIONS.filter((option) => option.value === form.role)}
                                    onChange={(value) =>
                                        setForm((current) => ({ ...current, role: PROFILE_ROLES.find((role) => role === value) }))
                                    }
                                    loadOptions={() => ({ data: ROLE_OPTIONS })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className={dashboardLabelClass} htmlFor="profile-discord">
                                    Discord
                                </label>
                                <input
                                    id="profile-discord"
                                    maxLength={64}
                                    placeholder="Your Discord username"
                                    className={dashboardInputClass}
                                    value={form.discord}
                                    onChange={(e) => setField('discord', e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className={dashboardLabelClass} htmlFor="profile-social-links">
                                Social Media Links
                            </label>
                            <textarea
                                id="profile-social-links"
                                maxLength={1000}
                                placeholder="Twitter, Twitch, Liquipedia... one per line"
                                className={textareaClass}
                                value={form.socialLinks}
                                onChange={(e) => setField('socialLinks', e.target.value)}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={dashboardLabelClass} htmlFor="profile-note">
                                Anything else?
                            </label>
                            <textarea
                                id="profile-note"
                                maxLength={1000}
                                placeholder="Team, other accounts, how you know it is them"
                                className={textareaClass}
                                value={form.note}
                                onChange={(e) => setField('note', e.target.value)}
                            />
                        </div>

                        {submit.isError && (
                            <p
                                role="alert"
                                className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300"
                            >
                                {submit.error.message}
                            </p>
                        )}

                        <div className="flex justify-end">
                            <Button
                                className="h-10 rounded-xl bg-brand-700 px-6 text-sm font-bold text-white"
                                type="submit"
                                isPending={submit.isPending}
                            >
                                Submit Profile
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    )
}
