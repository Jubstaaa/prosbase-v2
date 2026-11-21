# @prosbase/riot-api

A thin wrapper over [twisted](https://github.com/Sansossio/twisted) for the Riot endpoints Prosbase uses: account-v1 (Riot ID, active region), summoner-v4, league-v4 (entries by PUUID, Challenger/Grandmaster/Master ladders), match-v5 (ids, match, timeline) and spectator-v5. Used by the main and match workers and by the API (live games, admin account lookups).

- `src/client.ts`: lazy `LolApi` and `RiotApi` clients and the region mapping. Accepts platform ids (`euw1`) and short codes (`EUW`); an unknown region throws instead of quietly querying another server.
- `src/index.ts`: one function per call, each raced against a 15 s timeout (twisted takes no abort signal, so the abandoned request ends on its own).
- `src/schemas.ts`: zod schemas for the match-v5 and spectator-v5 fields something reads; `RiotMatch` and `RiotActiveGame` are inferred from them. `getMatchById` and `getActiveRankedGame` validate the response before returning it.
- `src/errors.ts`: `riotErrorStatus()` and `isRiotNotFound()` to tell a 404 from a failure, and `RiotResponseError` for a response that does not match its schema. `getActiveRankedGame` returns `null` when the player is in no game or not in ranked solo; only then is the full spectator schema applied.

Reads `RIOT_API_KEY` on the first call; a missing key throws there. Scripts: `test`, `type-check`, `lint`.

## Rate limits

What the code relies on:

- **twisted retries once on 429** for the `LolApi` endpoints (`rateLimitRetry: true`, `rateLimitRetryAttempts: 1`); the account-v1 `RiotApi` client runs on twisted's defaults. There is no shared limiter in front of the key; callers keep within the limits by batching, in fixed groups of parallel calls (`chunk` from es-toolkit plus `Promise.allSettled`), so one failed call does not drop the rest of the group.
- **Limits are per method as well as per key.** Riot gives each method its own bucket on top of the key's application limit, so the tight one is the one to plan around, not the total.
- **account-v1 is the bottleneck**: about 1000 requests per 60 seconds per regional group. Summoner refresh spreads Riot ID checks over a 3-6 hour window with a per-account offset so they never arrive as one wave, and caps active-region lookups (40 per run), which spend from the same bucket.
- **league-v4 sometimes answers an empty list for a ranked account.** A stored rank is kept until the empty answer repeats three times in a row (`nextRankState` in the worker); one blip must not wipe a rank.
- A **development key** (24 hours, much lower limits) is enough to develop against but makes every job slow; see the [README](../../README.md#getting-data-locally).
