const LIQUIPEDIA_API = 'https://api.liquipedia.net/api/v3'
// Liquipedia also has a newer API but let's try their standard MediaWiki first if possible
// Wait, Liquipedia usually requires an API Key for their v3 API. 
// BUT! They also have a MediaWiki endpoint that is sometimes open.

async function testLiquipedia() {
    console.log('━━━ TESTING LIQUIPEDIA (MEDIAWIKI) ━━━')
    
    // Attempting to see if their Cargo is accessible
    const url = 'https://liquipedia.net/leagueoflegends/api.php'
    const params = new URLSearchParams({
        action: 'cargoquery',
        tables: 'Players',
        fields: 'id,name,image,nationality,twitter,twitch,facebook,instagram',
        where: 'id="Faker"',
        format: 'json',
        origin: '*'
    })

    try {
        const res = await fetch(`${url}?${params}`, {
            headers: { 'User-Agent': 'Prosbase/2.0 (contact@prosbase.com)' }
        })
        const data = await res.json()
        console.log('Liquipedia Raw:', JSON.stringify(data, null, 2))
    } catch (err: any) {
        console.error('Error:', err.message)
    }
}

testLiquipedia().catch(console.error)
