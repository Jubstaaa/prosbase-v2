const WIKI_API = 'https://lol.fandom.com/api.php'
const USER_AGENT = 'Prosbase/2.0 (https://prosbase.com)'

async function testCargo() {
    console.log('[TestCargo] Broad query for Faker...')

    const params = new URLSearchParams({
        action: 'cargoquery',
        tables: 'Players',
        fields: 'Players._pageID=id,Players.OverviewPage,Players.Player,Players.Name,Players.Team,Players.Role,Players.Country,Players.Birthdate,Players.Image',
        where: 'Players.Player LIKE "%Faker%"',
        limit: '5',
        format: 'json',
    })

    const res = await fetch(`${WIKI_API}?${params}`, {
        headers: { 'User-Agent': USER_AGENT },
    })

    const data = await res.json()
    console.log('[TestCargo] Full API Response:', JSON.stringify(data, null, 2))
}

testCargo().catch(console.error)
