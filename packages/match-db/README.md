# @prosbase/match-db

MongoDB access for match timelines. The match worker writes one document per match and participant to `match_timeline_events` in the `prosbase` database: item purchases and skill level-ups with timestamps, keyed by the Postgres `match_info` row. A TTL index removes documents 90 days after they were written. The API reads them for probuild details (build order, skill order).

- `src/client.ts`: lazy `MongoClient` from `MONGODB_URL`, `getTimelineCollection()`, and `ensureIndexes()`, which the match worker runs at startup.
- `src/models/`: the document type.

Reads `MONGODB_URL`. Scripts: `type-check`, `lint`.
