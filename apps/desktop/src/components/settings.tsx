import { useCallback, useState } from 'react'

import type { AppConfig } from '../lib/tauri.ts'

interface SettingsProps {
    config: AppConfig
    onSave: (config: AppConfig) => void
}

const inputClass = 'mt-1.5 w-full bg-pb-graylight/50 border border-white/[0.06] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-brand-500/50 focus:bg-pb-graylight transition-colors'

export function Settings({ config, onSave }: SettingsProps) {
    const [form, setForm] = useState<AppConfig>({ ...config })

    const set = useCallback(<K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }))
    }, [])

    return (
        <div className="max-w-xl mx-auto p-6 space-y-5">
            <Section title="General">
                <Field label="API URL">
                    <input type="text" value={form.api_url} onChange={(e) => set('api_url', e.target.value)} className={inputClass} />
                </Field>
                <Field label="League of Legends Path" hint="macOS: /Applications/League of Legends.app/Contents/LoL/Game/LeagueofLegends.app/Contents/MacOS/LeagueofLegends">
                    <input type="text" value={form.lol_path} onChange={(e) => set('lol_path', e.target.value)} className={inputClass} />
                </Field>
            </Section>

            <Section title="Twitch Bot">
                <Field label="Channel">
                    <input type="text" value={form.twitch_channel} onChange={(e) => set('twitch_channel', e.target.value)} className={inputClass} placeholder="jubstaaa" />
                </Field>
                <Field label="OAuth Token" hint="twitchtokengenerator.com'dan al">
                    <input type="password" value={form.twitch_oauth} onChange={(e) => set('twitch_oauth', e.target.value)} className={inputClass} placeholder="oauth:..." />
                </Field>
                <Field label="Client ID">
                    <input type="text" value={form.twitch_client_id} onChange={(e) => set('twitch_client_id', e.target.value)} className={inputClass} />
                </Field>
            </Section>

            <Section title="Title Update" subtitle="opsiyonel">
                <Field label="Broadcaster OAuth" hint="channel:manage:broadcast scope lazim">
                    <input type="password" value={form.twitch_broadcaster_token} onChange={(e) => set('twitch_broadcaster_token', e.target.value)} className={inputClass} />
                </Field>
                <Field label="Broadcaster ID">
                    <input type="text" value={form.twitch_broadcaster_id} onChange={(e) => set('twitch_broadcaster_id', e.target.value)} className={inputClass} />
                </Field>
            </Section>

            <Section title="Automation">
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Poll Duration (s)">
                        <input type="number" value={form.poll_duration} onChange={(e) => set('poll_duration', parseInt(e.target.value, 10) || 45)} className={inputClass} />
                    </Field>
                    <Field label="Scan Interval (ms)">
                        <input type="number" value={form.scan_interval_ms} onChange={(e) => set('scan_interval_ms', parseInt(e.target.value, 10) || 60000)} className={inputClass} />
                    </Field>
                </div>
                <label className="flex items-center gap-3 cursor-pointer mt-2 px-1">
                    <div className={`w-9 h-5 rounded-full transition-colors relative ${form.auto_spectate ? 'bg-brand-500' : 'bg-white/10'}`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform shadow-md ${form.auto_spectate ? 'left-[18px]' : 'left-0.5'}`} />
                    </div>
                    <span className="text-sm font-medium text-white/80">Auto Spectate</span>
                </label>
            </Section>

            <button
                onClick={() => onSave(form)}
                className="w-full py-3 bg-brand-500 hover:bg-brand-600 rounded-xl text-sm font-black uppercase tracking-wider transition-all shadow-lg shadow-brand-500/20 hover:shadow-brand-500/30"
            >
                Save Settings
            </button>
        </div>
    )
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
    return (
        <div className="bg-pb-graymid rounded-2xl border border-white/[0.04] overflow-hidden shadow-xl">
            <div className="px-5 py-3 border-b border-white/[0.04] flex items-center gap-2">
                <span className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em]">{title}</span>
                {subtitle && <span className="text-[9px] text-white/20 font-medium">({subtitle})</span>}
            </div>
            <div className="p-4 space-y-3">
                {children}
            </div>
        </div>
    )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="text-[10px] font-bold text-white/40 uppercase tracking-wider">{label}</span>
            {children}
            {hint && <span className="text-[9px] text-white/20 mt-1 block leading-relaxed">{hint}</span>}
        </label>
    )
}
