# @prosbase/lolesports

Client and domain logic for the unofficial lolesports.com APIs: the schedule and event API (`esports-api.lolesports.com/persisted/gw`) and the live stats feed (`feed.lolesports.com/livestats/v1`). Used by the esports worker (polling, recording, model training) and the API (event details, standings, reading what the worker published).

| Module            | What                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `client.ts`       | Requests with an 8 s timeout; returns `{ status: 'ok' \| 'empty' \| 'disabled' \| 'error' }` instead of throwing    |
| `endpoints.ts`    | One function per endpoint (`fetchSchedule`, `fetchLive`, `fetchEventDetails`, `fetchWindow`, `fetchStandings`, ...) |
| `leagues.ts`      | The tracked leagues                                                                                                 |
| `normalize.ts`    | Raw feed shapes (`raw.types.ts`) to the types in `@prosbase/shared`                                                 |
| `live-frame.ts`   | Live snapshots from feed windows                                                                                    |
| `game-events.ts`  | Kills, objectives and other events derived from consecutive frames                                                  |
| `entity-index.ts` | Matches feed teams and players to Prosbase records                                                                  |
| `win-model.ts`    | Logistic win-probability model: training, calibration check, prediction                                             |
| `keys.ts`         | `ESPORTS_KEYS`, the Redis keys the worker writes and the API reads, and JSON read/write helpers                     |

The API key is the public one lolesports.com ships in its own front end, not a secret; `LOLESPORTS_API_KEY` overrides it if Riot rotates it. Tests run against recorded responses in `src/fixtures/`. Scripts: `test`, `type-check`, `lint`.
