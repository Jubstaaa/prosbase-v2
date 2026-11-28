import { useCallback, useState } from 'react'

import type { Settings as SettingsValues } from '../../tauri/commands.ts'

import { errorMessage } from '../../tauri/commands.ts'

interface SettingsProps {
    onSave: (settings: SettingsValues) => Promise<void>
    settings: SettingsValues
}

const inputClass =
    'mt-1.5 w-full bg-pb-graylight/50 border border-white/[0.06] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-brand-500/50 focus:bg-pb-graylight transition-colors'

export function Settings({ onSave, settings }: SettingsProps) {
    const [form, setForm] = useState<SettingsValues>({ ...settings })
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)

    const set = useCallback(
        <K extends keyof SettingsValues>(key: K, value: SettingsValues[K]) => {
            setForm(prev => ({ ...prev, [key]: value }))
        },
        []
    )

    const handleSave = useCallback(async () => {
        setSaving(true)
        setError('')
        try {
            await onSave(form)
        } catch (err) {
            setError(errorMessage(err) || 'Saving the settings failed')
        } finally {
            setSaving(false)
        }
    }, [form, onSave])

    return (
        <div className="max-w-xl mx-auto p-6 space-y-5">
            <div className="bg-pb-graymid rounded-2xl border border-white/[0.04] overflow-hidden shadow-xl">
                <div className="px-5 py-3 border-b border-white/[0.04]">
                    <span className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em]">
                        Twitch
                    </span>
                </div>
                <div className="p-4 space-y-3">
                    <label className="block">
                        <span className="text-[10px] font-bold text-white/40 uppercase tracking-wider">
                            Channel
                        </span>
                        <input
                            className={inputClass}
                            onChange={e => {
                                set('twitch_channel', e.target.value)
                            }}
                            placeholder="jubstaaa"
                            type="text"
                            value={form.twitch_channel}
                        />
                    </label>
                    <label className="block">
                        <span className="text-[10px] font-bold text-white/40 uppercase tracking-wider">
                            OAuth Token
                        </span>
                        <input
                            className={inputClass}
                            onChange={e => {
                                set('twitch_oauth', e.target.value)
                            }}
                            placeholder="oauth:..."
                            type="password"
                            value={form.twitch_oauth}
                        />
                        <span className="text-[9px] text-white/20 mt-1 block">
                            twitchtokengenerator.com — chat:read + chat:edit +
                            channel:manage:broadcast
                        </span>
                    </label>
                    <label className="block">
                        <span className="text-[10px] font-bold text-white/40 uppercase tracking-wider">
                            Client ID
                        </span>
                        <input
                            className={inputClass}
                            onChange={e => {
                                set('twitch_client_id', e.target.value)
                            }}
                            type="text"
                            value={form.twitch_client_id}
                        />
                    </label>
                </div>
            </div>

            {error && (
                <div
                    className="text-xs font-bold text-pb-red/80 bg-pb-red/10 border border-pb-red/20 rounded-lg px-3 py-2"
                    role="alert">
                    {error}
                </div>
            )}

            <button
                className="w-full py-3 bg-brand-500 hover:bg-brand-600 disabled:bg-brand-500/30 disabled:cursor-not-allowed rounded-xl text-sm font-black uppercase tracking-wider transition-all shadow-lg shadow-brand-500/20 hover:shadow-brand-500/30"
                disabled={saving}
                onClick={() => void handleSave()}>
                Save Settings
            </button>
        </div>
    )
}
