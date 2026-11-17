import { players } from '@prosbase/db'
import { sql } from 'drizzle-orm'

// Old links use mixed-case slugs (/player/WyllyNA). An exact match wins, so a manual
// "Gosu" and a fandom "gosu" both stay reachable; otherwise any casing resolves.
export function playerSlugIs(slug: string) {
    return sql`${players.slug} = coalesce(
        (select p.slug from players p where p.slug = ${slug}),
        (select p.slug from players p where lower(p.slug) = lower(${slug}) order by p.slug limit 1)
    )`
}
