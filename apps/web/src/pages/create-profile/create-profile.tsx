import { useMutation } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { type Dispatch, type SetStateAction, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import type { ProfileRequestInput } from '@/lib/api.ts'

import {
    OptionSelect,
    type SelectOption,
} from '@/components/filters/option-select.tsx'
import { Button } from '@/components/ui/button.tsx'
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

type ProfileSubmit = ReturnType<typeof useProfileSubmit>

interface TextFieldProps {
    field: ProfileTextField
    id: string
    label: string
    multiline?: boolean
    onChange: (key: ProfileTextField, value: string) => void
    placeholder: string
    required?: boolean
    value?: string | undefined
}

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

    const submit = useProfileSubmit()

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
                    <SuccessNotice />
                ) : (
                    <ProfileForm
                        form={form}
                        setField={setField}
                        setForm={setForm}
                        submit={submit}
                    />
                )}
            </div>
        </div>
    )
}

function ProfileForm({
    form,
    setField,
    setForm,
    submit,
}: {
    form: ProfileRequestInput
    setField: (key: ProfileTextField, value: string) => void
    setForm: Dispatch<SetStateAction<ProfileRequestInput>>
    submit: ProfileSubmit
}) {
    return (
        <form
            className="space-y-5"
            onSubmit={event => {
                event.preventDefault()
                submit.mutate(form)
            }}>
            <div className="grid gap-5 md:grid-cols-2">
                <TextField
                    field="ghostName"
                    id="profile-ghost-name"
                    label="Account (Riot ID)"
                    onChange={setField}
                    placeholder="Name#TAG"
                    value={form.ghostName}
                />
                <TextField
                    field="rosterName"
                    id="profile-roster-name"
                    label="Player Name"
                    onChange={setField}
                    placeholder="e.g. Faker"
                    required
                    value={form.rosterName}
                />
                <div className="space-y-2">
                    <span className={dashboardLabelClass}>Role</span>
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
                <TextField
                    field="discord"
                    id="profile-discord"
                    label="Discord"
                    onChange={setField}
                    placeholder="Your Discord username"
                    value={form.discord}
                />
            </div>
            <TextField
                field="socialLinks"
                id="profile-social-links"
                label="Social Media Links"
                multiline
                onChange={setField}
                placeholder="Twitter, Twitch, Liquipedia... one per line"
                value={form.socialLinks}
            />
            <TextField
                field="note"
                id="profile-note"
                label="Anything else?"
                multiline
                onChange={setField}
                placeholder="Team, other accounts, how you know it is them"
                value={form.note}
            />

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
                    disabled={submit.isPending}
                    type="submit">
                    Submit Profile
                </Button>
            </div>
        </form>
    )
}

function SuccessNotice() {
    return (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
            <CheckCircle2 className="h-12 w-12 text-brand-500" />
            <h2 className="text-xl font-black text-white">Thanks, we got it</h2>
            <p className={dashboardHelperClass}>
                We will review the request and add the profile once it checks
                out.
            </p>
            <Link
                className="text-sm font-bold text-brand-500 hover:underline"
                to="/ghosts">
                Back to ghosts
            </Link>
        </div>
    )
}

function TextField({
    field,
    id,
    label,
    multiline = false,
    onChange,
    placeholder,
    required = false,
    value,
}: TextFieldProps) {
    return (
        <div className="space-y-2">
            <label className={dashboardLabelClass} htmlFor={id}>
                {label}
            </label>
            {multiline ? (
                <textarea
                    className={textareaClass}
                    id={id}
                    maxLength={1000}
                    onChange={e => {
                        onChange(field, e.target.value)
                    }}
                    placeholder={placeholder}
                    value={value}
                />
            ) : (
                <input
                    className={dashboardInputClass}
                    id={id}
                    maxLength={64}
                    onChange={e => {
                        onChange(field, e.target.value)
                    }}
                    placeholder={placeholder}
                    required={required}
                    value={value}
                />
            )}
        </div>
    )
}

function useProfileSubmit() {
    return useMutation({ mutationFn: api.createProfileRequest })
}
