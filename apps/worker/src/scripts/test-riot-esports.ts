const LOLESPORTS_API = 'https://esports-api.lolesports.com/persisted/gw'
const NEW_API_KEY = '0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z'

async function testRiotV2() {
    console.log('━━━ TESTING RIOT ESPORTS API V2 (NEW KEY) ━━━')
    
    const headers = { 
        'x-api-key': NEW_API_KEY,
        'Referer': 'https://lolesports.com/',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
    }

    try {
        console.log('[1] Fetching Leagues...')
        const res = await fetch(`${LOLESPORTS_API}/getLeagues?hl=en-US`, { headers })
        const data = await res.json()
        
        if (res.status === 200) {
            const leagues = data.data?.leagues || []
            console.log(`SUCCESS! Found ${leagues.length} leagues.`)
            console.log('Sample League:', JSON.stringify(leagues[0], null, 2))

            // Try to fetch teams for the first league
            if (leagues.length > 0) {
                const leagueId = leagues[0].id
                console.log(`\n[2] Fetching Teams for League: ${leagues[0].name} (ID: ${leagueId})...`)
                const teamsRes = await fetch(`${LOLESPORTS_API}/getTeams?hl=en-US&leagueId=${leagueId}`, { headers })
                const teamsData = await teamsRes.json()
                console.log(`Found ${teamsData.data?.teams?.length || 0} teams.`)
                if (teamsData.data?.teams?.length > 0) {
                    console.log('Sample Team:', JSON.stringify(teamsData.data.teams[0], null, 2))
                }
            }
        } else {
            console.log(`Failed with status: ${res.status}`, JSON.stringify(data, null, 2))
        }
    } catch (err: any) {
        console.error('Error:', err.message)
    }
}

testRiotV2().catch(console.error)
