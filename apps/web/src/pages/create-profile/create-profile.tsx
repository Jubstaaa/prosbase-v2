import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'

export function CreateProfilePage() {
    const [searchParams] = useSearchParams()
    const ghostName = searchParams.get('ghost_name') || ''

    useEffect(() => {
        // Tally Embed Script
        const script = document.createElement('script')
        script.src = 'https://tally.so/widgets/embed.js'
        script.async = true
        document.body.appendChild(script)

        return () => {
            document.body.removeChild(script)
        }
    }, [])

    const tallyUrl = new URL('https://tally.so/embed/3EJar4')
    tallyUrl.searchParams.set('dynamicHeight', '1')
    if (ghostName) {
        tallyUrl.searchParams.set('ghost_name', ghostName)
    }

    return (
        <div className="flex flex-col gap-8 w-full max-w-4xl mx-auto min-h-[80vh]">
            <div className="flex flex-col gap-2 px-4">
                <h1 className="text-3xl font-black italic text-white uppercase tracking-tighter">Submit <span className="text-brand-500">Player Profile</span></h1>
                <p className="text-pb-white/40 font-bold uppercase tracking-widest text-xs italic">Help us identify high ELO summoners and build the database</p>
            </div>

            <div className="bg-pb-graymid rounded-[40px] p-2 lg:p-8 border border-white/[0.02] shadow-2xl overflow-hidden min-h-[600px] relative">
                <iframe
                    data-tally-src={tallyUrl.toString()}
                    loading="lazy"
                    width="100%"
                    height="100%"
                    className="min-h-[600px] border-none"
                    title="Create Profile"
                ></iframe>
            </div>
        </div>
    )
}
