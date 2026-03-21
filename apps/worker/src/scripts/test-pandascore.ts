// Note: Pandascore usually requires an API Token. 
// I'll try a search or check public accessibility if possible, or use a known test token format.
const PANDASCORE_API = 'https://api.pandascore.co/lol'
const TEST_TOKEN = 'your_token_here' // We need to see if we can get a free one

async function testPandascore() {
    console.log('━━━ TESTING PANDASCORE API ━━━')
    
    // Let's try to search for Faker or T1 to see the data depth
    // Note: This will likely fail without a token, but I'm checking the structure
    try {
        console.log('[1] Fetching Team Details (T1)...')
        // In Pandascore, we search teams
        const res = await fetch(`${PANDASCORE_API}/teams?filter[name]=T1`, {
            headers: {
                'Authorization': `Bearer ${TEST_TOKEN}`,
                'Accept': 'application/json'
            }
        })
        
        const data = await res.json()
        console.log('Response Status:', res.status)
        console.log('Sample Team Data:', JSON.stringify(data[0], null, 2))
    } catch (err: any) {
        console.error('Error:', err.message)
    }
}

// testPandascore().catch(console.error)
console.log('Kanka, Pandascore için bir API Key (Token) gerekiyor. Ücretsiz alabiliyoruz.')
