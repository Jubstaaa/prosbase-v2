const WIKI_API = 'https://lol.fandom.com/api.php'
const USER_AGENT = 'Prosbase/2.0 (https://prosbase.com; contact@prosbase.com) Bot/1.0'

async function verifyWorkerData() {
    console.log('[Verification] Testing exact worker query logic...')

    const params = new URLSearchParams({
        action: 'cargoquery',
        tables: 'Players',
        fields: 'Players._pageID=leaguepediaId,Players._pageName=pageName,Players.Player,Players.Name,Players.Team,Players.Role,Players.Country,Players.Birthdate,Players.Image,Players.Twitter,Players.Twitch,Players.YouTube,Players.Instagram,Players.Facebook',
        where: 'Players.Player = "Faker" OR Players.Player = "Caps"',
        format: 'json',
        origin: '*'
    })

    try {
        const res = await fetch(`${WIKI_API}?${params}`, {
            headers: { 'User-Agent': USER_AGENT }
        })

        const data = await res.json()
        
        if (data.error) {
            console.error('[Verification] Error:', data.error.info)
            return
        }

        console.log('\n[Verification] RAW DATA FROM LEAGUEPEDIA:')
        console.log(JSON.stringify(data.cargoquery, null, 2))

        console.log('\n[Analysis]')
        data.cargoquery.forEach((item: any) => {
            const p = item.title
            console.log(`\nPlayer: ${p.Player}`)
            console.log(`- PageID: ${p.leaguepediaId}`)
            console.log(`- Real Name: ${p.Name}`)
            console.log(`- Team: ${p.Team}`)
            console.log(`- Country: ${p.Country}`)
            console.log(`- Image: ${p.Image}`)
            console.log(`- Socials: Twitter(${p.Twitter}), Twitch(${p.Twitch}), YouTube(${p.YouTube}), IG(${p.Instagram})`)
        })

    } catch (err: any) {
        console.error('[Verification] Fatal failed:', err.message)
    }
}

verifyWorkerData().catch(console.error)
