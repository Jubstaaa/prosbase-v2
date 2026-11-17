import { players } from '@prosbase/db'
import { sql } from 'drizzle-orm'

// A live slug wins, then a slug the player used to have, then any casing of a live slug.
// The redirect step keeps old links on the same person even when a namesake now owns
// the lowercase form (manual "Gosu" became gosu-1 while fandom "gosu" stayed).
export function playerSlugIs(slug: string) {
    return sql`${players.slug} = coalesce(
        (select p.slug from players p where p.slug = ${slug}),
        (select p.slug from player_slug_redirects r join players p on p.id = r.player_id where r.old_slug = ${slug}),
        (select p.slug from players p where lower(p.slug) = lower(${slug}) order by p.slug limit 1)
    )`
}
