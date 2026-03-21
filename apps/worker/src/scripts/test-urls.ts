async function verifyUrls() {
    console.log('━━━ VERIFYING FANDOM IMAGE URLS (V2) ━━━')
    
    const tests = [
        { name: 'T1 Logo', file: 'T1 logo std.png' },
        { name: 'Faker Photo', file: 'T1 Faker 2024.png' }
    ]

    for (const t of tests) {
        // Test 1: Filepath (lowercase p)
        const url1 = `https://lol.fandom.com/wiki/Special:Filepath/${t.file.replace(/\s/g, '_')}`
        // Test 2: Special:FilePath (standard)
        const url2 = `https://lol.fandom.com/wiki/Special:FilePath/${t.file.replace(/\s/g, '_')}`

        try {
            const res1 = await fetch(url1, { method: 'GET' })
            console.log(`[${res1.status}] Filepath (low-p): ${url1}`)
            
            const res2 = await fetch(url2, { method: 'GET' })
            console.log(`[${res2.status}] FilePath (std): ${url2}`)
        } catch (err: any) {
            console.error(`Error: ${err.message}`)
        }
    }
}

verifyUrls().catch(console.error)
