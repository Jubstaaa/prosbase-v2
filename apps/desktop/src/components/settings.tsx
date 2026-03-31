import { useCallback, useState } from 'react'

import type { AppConfig } from '../lib/tauri.ts'

interface SettingsProps {
    config: AppConfig
    onSave: (config: AppConfig) => void
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="text-xs font-bold text-white/50 uppercase tracking-wider">{label}</span>
            {children}
            {hint && <span className="text-[10px] text-white/30 mt-1 block">{hint}</span>}
        </label>
    )
}

const inputClass = 'mt-1 w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500'

export function Settings({ config, onSave }: SettingsProps) {
    const [form, setForm] = useState<AppConfig>({ ...config })

    const set = useCallback(<K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }))
    }, [])

    return (
        <div className="max-w-lg mx-auto p-6 space-y-6">
            <h2 className="text-xl font-bold">Settings</h2>

            <div className="space-y-1">
                <h3 className="text-xs font-bold text-purple-400 uppercase tracking-widest">General</h3>
                <div className="space-y-3 bg-white/[0.02] border border-white/5 rounded-xl p-4">
                    <Field label="API URL">
                        <input type="text" value={form.api_url} onChange={(e) => set('api_url', e.target.value)} className={inputClass} />
                    </Field>
                    <Field label="League of Legends Path" hint="macOS: /Applications/League of Legends.app/Contents/LoL/Game/LeagueOfLegends.app/Contents/MacOS/LeagueOfLegends">
                        <input type="text" value={form.lol_path} onChange={(e) => set('lol_path', e.target.value)} className={inputClass} />
                    </Field>
                </div>
            </div>

            <div className="space-y-1">
                <h3 className="text-xs font-bold text-purple-400 uppercase tracking-widest">Twitch Bot</h3>
                <div className="space-y-3 bg-white/[0.02] border border-white/5 rounded-xl p-4">
                    <Field label="Channel" hint="Bot'un baglancagi kanal">
                        <input type="text" value={form.twitch_channel} onChange={(e) => set('twitch_channel', e.target.value)} className={inputClass} />
                    </Field>
                    <Field label="OAuth Token" hint="oauth:xxx formatinda — twitchtokengenerator.com'dan al">
                        <input type="password" value={form.twitch_oauth} onChange={(e) => set('twitch_oauth', e.target.value)} className={inputClass} placeholder="oauth:..." />
                    </Field>
                    <Field label="Client ID" hint="Twitch Developer Console'dan">
                        <input type="text" value={form.twitch_client_id} onChange={(e) => set('twitch_client_id', e.target.value)} className={inputClass} />
                    </Field>
                </div>
            </div>

            <div className="space-y-1">
                <h3 className="text-xs font-bold text-purple-400 uppercase tracking-widest">Title Update (opsiyonel)</h3>
                <div className="space-y-3 bg-white/[0.02] border border-white/5 rounded-xl p-4">
                    <Field label="Broadcaster OAuth" hint="channel:manage:broadcast scope'u lazim">
                        <input type="password" value={form.twitch_broadcaster_token} onChange={(e) => set('twitch_broadcaster_token', e.target.value)} className={inputClass} />
                    </Field>
                    <Field label="Broadcaster ID">
                        <input type="text" value={form.twitch_broadcaster_id} onChange={(e) => set('twitch_broadcaster_id', e.target.value)} className={inputClass} />
                    </Field>
                </div>
            </div>

            <div className="space-y-1">
                <h3 className="text-xs font-bold text-purple-400 uppercase tracking-widest">Automation</h3>
                <div className="space-y-3 bg-white/[0.02] border border-white/5 rounded-xl p-4">
                    <Field label="Poll Duration (seconds)">
                        <input type="number" value={form.poll_duration} onChange={(e) => set('poll_duration', parseInt(e.target.value, 10) || 45)} className={inputClass} />
                    </Field>
                    <Field label="Game Scan Interval (ms)" hint="Ne siklikla yeni oyun arancak (default: 60000 = 1dk)">
                        <input type="number" value={form.scan_interval_ms} onChange={(e) => set('scan_interval_ms', parseInt(e.target.value, 10) || 60000)} className={inputClass} />
                    </Field>
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input type="checkbox" checked={form.auto_spectate} onChange={(e) => set('auto_spectate', e.target.checked)} className="w-4 h-4 rounded accent-purple-500" />
                        <span className="text-sm font-medium">Auto Spectate (poll bitince LoL otomatik acilsin)</span>
                    </label>
                </div>
            </div>

            <button
                onClick={() => onSave(form)}
                className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm font-bold transition-colors"
            >
                Save
            </button>
        </div>
    )
}
