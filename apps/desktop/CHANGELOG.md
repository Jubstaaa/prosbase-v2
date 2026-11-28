# Changelog

## [0.1.20](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.19...desktop-v0.1.20) (2026-11-21)

### Security

- **desktop:** the admin token is kept only in the backend (credential store and memory); the app window never sees it, and `config.json` never stores a token ([#138](https://github.com/Jubstaaa/prosbase-v2/issues/138))
- **desktop:** the spectator encryption key is no longer written to the activity log or error messages ([#138](https://github.com/Jubstaaa/prosbase-v2/issues/138))

### Bug Fixes

- **desktop:** `config.json` is written atomically and readable only by the owner; settings, file and credential store stay consistent when a save fails ([#138](https://github.com/Jubstaaa/prosbase-v2/issues/138))
- **desktop:** a credential-store read that fails at startup no longer lets the next save delete the stored tokens, and a failed logout keeps you logged in with the reason shown ([#138](https://github.com/Jubstaaa/prosbase-v2/issues/138))
- **desktop:** settings that cannot be loaded block with a Retry screen instead of opening empty settings; load and logout warnings show on the login screen ([#138](https://github.com/Jubstaaa/prosbase-v2/issues/138))
- **desktop:** a spectator client that exits right after launch, or a League process that cannot be closed, is reported instead of looking successful ([#138](https://github.com/Jubstaaa/prosbase-v2/issues/138))
- **desktop:** the game is found through the Riot Client install entry, and League is closed without a console window ([#138](https://github.com/Jubstaaa/prosbase-v2/issues/138))

## [0.1.19](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.18...desktop-v0.1.19) (2026-11-21)

### Bug Fixes

- **desktop:** sign out when the API rejects the saved admin token instead of retrying with it, and report command failures as typed errors ([#120](https://github.com/Jubstaaa/prosbase-v2/issues/120), [#115](https://github.com/Jubstaaa/prosbase-v2/issues/115))
- **api:** JWT admin tokens, zod-validated params, escaped LIKE search, typed esports/overlay routes ([#117](https://github.com/Jubstaaa/prosbase-v2/issues/117)) ([4311217](https://github.com/Jubstaaa/prosbase-v2/commit/4311217fe60e18f0c4cd6fc022f3cc9e890fbe95)), references [#103](https://github.com/Jubstaaa/prosbase-v2/issues/103)

## [0.1.18](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.17...desktop-v0.1.18) (2026-11-20)

### Bug Fixes

- **desktop:** overlay sync and Twitch chat failures are written to the activity log instead of being dropped, and an unreadable config.json is kept as config.invalid.json with a warning ([#94](https://github.com/Jubstaaa/prosbase-v2/issues/94)) ([6aaaaf4](https://github.com/Jubstaaa/prosbase-v2/commit/6aaaaf418fa8d727e54e0e34b437f1420c652f05))

### Dependencies

- **desktop:** reqwest 0.13 (HTTPS now uses rustls instead of the Windows TLS stack) ([#82](https://github.com/Jubstaaa/prosbase-v2/issues/82)) ([d193472](https://github.com/Jubstaaa/prosbase-v2/commit/d19347240b8e51fb90eba7951b56100e33b599f4))
- **desktop:** windows 0.62 and core-graphics 0.25 ([#83](https://github.com/Jubstaaa/prosbase-v2/issues/83)) ([8fff947](https://github.com/Jubstaaa/prosbase-v2/commit/8fff9470cf242ea4e64007e7c4fff78e780b10a1)) ([#80](https://github.com/Jubstaaa/prosbase-v2/issues/80)) ([279783b](https://github.com/Jubstaaa/prosbase-v2/commit/279783b93d658588025639a3e67ffb8de9bc75e0))

### Code Refactoring

- **desktop:** stream manager split into a game monitor and a game scan, pinned by characterisation tests ([#110](https://github.com/Jubstaaa/prosbase-v2/issues/110)) ([b033b40](https://github.com/Jubstaaa/prosbase-v2/commit/b033b40b171893ffe95eb327ef1ad13a8874d37d))
- **desktop:** Tauri crate split into feature modules ([#109](https://github.com/Jubstaaa/prosbase-v2/issues/109)) ([ee3254f](https://github.com/Jubstaaa/prosbase-v2/commit/ee3254fd9c9076441a4b7fbe50f170aa8948d6ad))
- **desktop:** App component split into hooks, and live-game payloads typed from @prosbase/types ([#101](https://github.com/Jubstaaa/prosbase-v2/issues/101)) ([48d78e7](https://github.com/Jubstaaa/prosbase-v2/commit/48d78e7d2b68e374a2f418e12280368f2dce2b0e)) ([#103](https://github.com/Jubstaaa/prosbase-v2/issues/103)) ([158f669](https://github.com/Jubstaaa/prosbase-v2/commit/158f6691e3a894bae10d8c44a2ff879fe5b34b0f))

## [0.1.17](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.16...desktop-v0.1.17) (2026-11-19)

### Features

- **desktop:** automatic updates via the Tauri updater ([#68](https://github.com/Jubstaaa/prosbase-v2/issues/68)) ([c644c8f](https://github.com/Jubstaaa/prosbase-v2/commit/c644c8fb640f09d0dd400c4cb90e4b5fdeacd9b3))

### Bug Fixes

- **desktop:** spectate Middle East games ([#78](https://github.com/Jubstaaa/prosbase-v2/issues/78)) ([fb3bacf](https://github.com/Jubstaaa/prosbase-v2/commit/fb3bacf0738a2de9a966bac8de3a5a9439d82aac))

### Code Refactoring

- **desktop:** replace tmi.js with @twurple/chat ([#67](https://github.com/Jubstaaa/prosbase-v2/issues/67)) ([ad357e6](https://github.com/Jubstaaa/prosbase-v2/commit/ad357e6fb0f9636a559464b94d7b413afc5281d0))

## [0.1.16](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.15...desktop-v0.1.16) (2026-11-18)

### Features

- **desktop:** keep the admin and Twitch tokens in the OS credential store ([#55](https://github.com/Jubstaaa/prosbase-v2/issues/55)) ([00396b8](https://github.com/Jubstaaa/prosbase-v2/commit/00396b87d2afad928ac4b140d05bbfb72cb706a0))

## [0.1.15](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.14...desktop-v0.1.15) (2026-11-18)

### Bug Fixes

- **desktop:** send the scoreboard key only when the League window is in the foreground, and report a key that could not be sent ([80be4cb](https://github.com/Jubstaaa/prosbase-v2/commit/80be4cbde3b66280dc707e1d519237c3afa8e263))
- **desktop:** Stop ends a Twitch connection that is still reconnecting and cancels a spectate in progress ([80be4cb](https://github.com/Jubstaaa/prosbase-v2/commit/80be4cbde3b66280dc707e1d519237c3afa8e263))
- **desktop:** an expired session logs out once and keeps settings changed since Start ([80be4cb](https://github.com/Jubstaaa/prosbase-v2/commit/80be4cbde3b66280dc707e1d519237c3afa8e263))
- **desktop:** a failed live-game check keeps spectating instead of ending the game; login errors other than a wrong password say so ([80be4cb](https://github.com/Jubstaaa/prosbase-v2/commit/80be4cbde3b66280dc707e1d519237c3afa8e263))
- **deps:** patch desktop rust security advisories ([f4514c9](https://github.com/Jubstaaa/prosbase-v2/commit/f4514c9000038a835f1f4499b11ff0a0075670b0))
- **deps:** patch desktop rustls and rand advisories ([c6c4c11](https://github.com/Jubstaaa/prosbase-v2/commit/c6c4c1105d5c08be0736949e5b9f5104a9038be1))

## [0.1.14](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.13...desktop-v0.1.14) (2026-08-04)

### Bug Fixes

- **api:** stop a slow live scan from caching "no active games" for 30s ([c9622aa](https://github.com/Jubstaaa/prosbase-v2/commit/c9622aa243aec562b7c495b6588b59e22b9c41e1))
- **desktop:** launch the Windows spectator with the same flags as macOS ([7e18288](https://github.com/Jubstaaa/prosbase-v2/commit/7e1828861e4069717b2ab1a087845aad91896023))

## [0.1.13](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.12...desktop-v0.1.13) (2026-08-04)

### Bug Fixes

- **desktop:** wait for League to exit before launching the next spectator ([cba1d75](https://github.com/Jubstaaa/prosbase-v2/commit/cba1d75554526bc6d230c289be78aee2f1f2c95c))
- **overlay:** stop the auto-scroll from restarting on every data poll ([f0cbaf2](https://github.com/Jubstaaa/prosbase-v2/commit/f0cbaf22e9c3da3c194d5f695059faf4ed9b1c79))

## [0.1.12](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.11...desktop-v0.1.12) (2026-08-04)

### Features

- **home:** add a most-played champions section from pro solo queue data ([0cb248e](https://github.com/Jubstaaa/prosbase-v2/commit/0cb248e3e0252e1e80664ab151455b31f5677045))
- **search:** find accounts by Riot ID, including ones since renamed ([5dba0c1](https://github.com/Jubstaaa/prosbase-v2/commit/5dba0c1220fae95a5da041423b2ba9b60d19f578)), closes [Name#TAG](https://github.com/Jubstaaa/Name/issues/TAG)
- **search:** fuzzy trigram search across players, teams, leagues, champions ([a4e9d74](https://github.com/Jubstaaa/prosbase-v2/commit/a4e9d74b36ca004c1429d51b11027bedc5915938))
- **seo:** add region, role and patch landing pages ([cd66fdb](https://github.com/Jubstaaa/prosbase-v2/commit/cd66fdbbad17e86becc6969880e66684f923cfc7))
- **web:** add a command palette for global search ([7fabbee](https://github.com/Jubstaaa/prosbase-v2/commit/7fabbee041e1a44d2ab1c0be82b74f8add133053))
- **web:** add a How Prosbase Works page and opt HTML into edge caching ([261af16](https://github.com/Jubstaaa/prosbase-v2/commit/261af16ac77f8cf56e937ec74306422f98060106))
- **web:** show how current each list is and what it covers ([ec30ecf](https://github.com/Jubstaaa/prosbase-v2/commit/ec30ecfa0d9ee7cb8dc497ddb46a7282e9771c81))
- **web:** turn the home page into a discovery page, move leaderboard to /leaderboards ([9265941](https://github.com/Jubstaaa/prosbase-v2/commit/9265941f549f72e153e1625280747debd0f29ef0))
- **worker:** add a script to backfill esports stats history ([a4c5901](https://github.com/Jubstaaa/prosbase-v2/commit/a4c5901086ec4583ce04b77d8a4363602db6c0d6))
- **worker:** discover ghost accounts from repeat appearances in pro games ([d8ec3bb](https://github.com/Jubstaaa/prosbase-v2/commit/d8ec3bb4db6a05b68c85b076dd5bf66987370314))

### Bug Fixes

- **api:** drop the throttle that made the live scan time out as a 520 ([c6b2149](https://github.com/Jubstaaa/prosbase-v2/commit/c6b2149d92247db6d6ae96b95a980f6470a60a04))
- **api:** return real Dates from the freshness queries ([2703d8e](https://github.com/Jubstaaa/prosbase-v2/commit/2703d8ebaf9665e95deb9f365c809394051b148d))
- **api:** stop offering games that are younger than the spectator delay ([fbb874a](https://github.com/Jubstaaa/prosbase-v2/commit/fbb874a3c7a026f5663a1b4781bcb76a9ca25df0))
- **desktop:** hardcode the API host and bound the live scan's runtime ([1194ce9](https://github.com/Jubstaaa/prosbase-v2/commit/1194ce9da51fa9cca0b215f2c265f0cc8670dcf8))
- **search:** rank exact and prefix hits above trigram similarity for players ([329b1c6](https://github.com/Jubstaaa/prosbase-v2/commit/329b1c651d8aa51597af8fee40935d41e3fde975))
- **search:** stop fuzzy name noise from burying former-Riot-ID hits ([863cc76](https://github.com/Jubstaaa/prosbase-v2/commit/863cc7643d9e447394eab068e0c41df73af7071d))
- **seo:** drop ddragon cosmetic champion variants ([fa979c4](https://github.com/Jubstaaa/prosbase-v2/commit/fa979c40c3999cc510081f2da0faf5062e7b0627))
- **seo:** keep cold patch lookups inside the SSR timeout ([f22847d](https://github.com/Jubstaaa/prosbase-v2/commit/f22847d6125e41cdb6d46e490518d8ed5d1672f0))
- **seo:** serve correct status codes, crawlable content and one canonical host ([0678140](https://github.com/Jubstaaa/prosbase-v2/commit/0678140c010260997a00b231b618f1cd3dcc8849))
- **seo:** validate a patch with an index lookup, not a full aggregate ([06fec22](https://github.com/Jubstaaa/prosbase-v2/commit/06fec22841d61ae8071c9f6783f06d659dc723f7))
- **web:** add a favicon ([85cc103](https://github.com/Jubstaaa/prosbase-v2/commit/85cc103a6263656b89bebf74c0426e6cfb215825))
- **web:** age probuilds from the final whistle instead of kickoff ([6d4e849](https://github.com/Jubstaaa/prosbase-v2/commit/6d4e849e0728a2aec08bf64c76cb035b321ba34c))
- **web:** order build lists by when the game ended, matching their labels ([7590ae6](https://github.com/Jubstaaa/prosbase-v2/commit/7590ae619ce875080ac5990b30a331da62fd362f))
- **web:** restore leaderboard data on mobile ([7566de2](https://github.com/Jubstaaa/prosbase-v2/commit/7566de2b8960e90a2e19945a14c731b38de43dfe))
- **web:** show a live copyright year and legal page revision dates ([a3c781d](https://github.com/Jubstaaa/prosbase-v2/commit/a3c781d4efaaa43d0c9d164364232deeabd3562f))
- **worker:** give identity checks their own queue so top ranks are not starved ([6f7dcf7](https://github.com/Jubstaaa/prosbase-v2/commit/6f7dcf79c94633c6968e63faa88bf78c45694782))
- **worker:** handle numeric social handles from Cargo ([465171a](https://github.com/Jubstaaa/prosbase-v2/commit/465171aaf350843fd8f5365935c6dfdc9bff141d))
- **worker:** spread the identity sweep instead of checking every account at once ([0dbf15f](https://github.com/Jubstaaa/prosbase-v2/commit/0dbf15fcf73fe0a3115f8c600a02cf2932d36fec))
- **worker:** stop 404 accounts from pinning the head of the identity queue ([343a8b8](https://github.com/Jubstaaa/prosbase-v2/commit/343a8b8beb3c5047a7b46eb6bbd07365e7ce054d))
- **worker:** unwedge the esports stats sync ([9134d72](https://github.com/Jubstaaa/prosbase-v2/commit/9134d7255f5618a50d9663f7909182ec137b3dfd))

### Performance Improvements

- **api:** list patches with an index walk instead of a full aggregate ([14dd294](https://github.com/Jubstaaa/prosbase-v2/commit/14dd2944975c3d9380e32225c7bbf9840bef8e95))
- **db:** index the ghost candidate scan ([fb68467](https://github.com/Jubstaaa/prosbase-v2/commit/fb68467d5fd6059abd22b31cf10325ff9cec7588))
- **web:** split admin, overlay and legal screens out of the main bundle ([96110a9](https://github.com/Jubstaaa/prosbase-v2/commit/96110a92c5530c16da7da8d719986455fa365477))
- **worker:** collect match ids in parallel and write them in bulk ([69bbc1b](https://github.com/Jubstaaa/prosbase-v2/commit/69bbc1b0b8e9a7bb378acca395a9a43256453a86))
- **worker:** split summoner refresh into hot rank and cold identity passes ([ca3ad60](https://github.com/Jubstaaa/prosbase-v2/commit/ca3ad60b1d5f19203e07fde8892eb085df03772d))
- **worker:** stop re-fetching known accounts in the leaderboard sync ([dea0f0c](https://github.com/Jubstaaa/prosbase-v2/commit/dea0f0c6b808821c5e01072ed8a70ead9e0b4a24))

## [0.1.11](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.10...desktop-v0.1.11) (2026-07-09)

### Features

- add /pentakills static meta and sitemap entry ([00760f6](https://github.com/Jubstaaa/prosbase-v2/commit/00760f6a5a09bb31e5f593a71a9a95a8b822f357))
- **api:** add meta resolution service ([931aeb2](https://github.com/Jubstaaa/prosbase-v2/commit/931aeb299514f26c194d69f4855908a69011270f))
- **api:** add per-tab player meta templates ([8482e01](https://github.com/Jubstaaa/prosbase-v2/commit/8482e01795e0f7a121842ad7ec980a5ff37df696))
- **api:** add public pentakill videos endpoint with player filter ([8e9bcbf](https://github.com/Jubstaaa/prosbase-v2/commit/8e9bcbfa417da98496748e5b87a12732866abd8d))
- **api:** add pure route-meta templates ([02d1495](https://github.com/Jubstaaa/prosbase-v2/commit/02d1495b197c6f9b1b86c132a6a7a5cc90186762))
- **api:** expose GET /api/meta endpoint ([8bf58cb](https://github.com/Jubstaaa/prosbase-v2/commit/8bf58cbae44fb2cde5a1ace07b0283f6ec90447c))
- **api:** resolve per-tab player meta with selective noindex ([e2811bb](https://github.com/Jubstaaa/prosbase-v2/commit/e2811bb8baa7a5db205a1cc94c26be52bb6650a2))
- expose herald/void-grub objectives and player gold to scoreboard ([f40c02c](https://github.com/Jubstaaa/prosbase-v2/commit/f40c02c8be2e212a82d9acc39c48126a284c74fc))
- **leaderboard:** add player search input ([dd7e0ee](https://github.com/Jubstaaa/prosbase-v2/commit/dd7e0ee8befb380d891b72f975ac6da9f7f57a0a))
- **leaderboard:** replace player search with select that navigates to player page ([152eb05](https://github.com/Jubstaaa/prosbase-v2/commit/152eb05f5424c28858cb39f69491ba92075d44f1))
- **leaderboard:** show region crest icons instead of region codes ([83a6d45](https://github.com/Jubstaaa/prosbase-v2/commit/83a6d4587dea301826f92f5d909676a941f6ea90))
- **player-stats:** add career and per-year sub-tabs ([26b0399](https://github.com/Jubstaaa/prosbase-v2/commit/26b0399a75ad1bae82d81e9f80c717c89c0448d4))
- **probuilds:** add player and rank filters ([133c550](https://github.com/Jubstaaa/prosbase-v2/commit/133c550e2dd7b851b268e38b3448e22162e2a102))
- **probuilds:** show game duration in match row and summary ([ecf57a5](https://github.com/Jubstaaa/prosbase-v2/commit/ecf57a580baa4c98bae330e0085b601eea3e75ba))
- **probuilds:** tier-threshold rank filter and wrapping filter bar ([862301e](https://github.com/Jubstaaa/prosbase-v2/commit/862301e44619daae26007d538a8229a5562d50bb))
- **search:** match players by roster name or summoner gameName[#tag](https://github.com/Jubstaaa/prosbase-v2/issues/tag) ([b62fd09](https://github.com/Jubstaaa/prosbase-v2/commit/b62fd09a97926cde7d88a3a27784473f43b650ee))
- **stats:** add player stats tab to sitemap and SSR meta ([aa3f06d](https://github.com/Jubstaaa/prosbase-v2/commit/aa3f06d0a47331ea3d734f04faf0905dff3765d5))
- **stats:** sync Leaguepedia scoreboard stats and add player Stats tab ([075b4f0](https://github.com/Jubstaaa/prosbase-v2/commit/075b4f01c65c211ca02c355830d11dbdfa8cc7cf))
- **types:** add RouteMeta interface ([2a0b3a5](https://github.com/Jubstaaa/prosbase-v2/commit/2a0b3a58760bd4324d236b35d4e03f879cc56b0e))
- **web:** add Cloudflare Worker for edge meta injection ([d8deaee](https://github.com/Jubstaaa/prosbase-v2/commit/d8deaee6a729c9fcc628bc6039b71f0b778cde87))
- **web:** add global Pentakills page with player filter and sidebar nav ([c574dca](https://github.com/Jubstaaa/prosbase-v2/commit/c574dca0ba889e57f55e9d21f661325426708164))
- **web:** add league column to leaderboard ([35b2b41](https://github.com/Jubstaaa/prosbase-v2/commit/35b2b414442b47e41f7493b0b527f8fd7e3b051e))
- **web:** add LoadMore and Pagination components ([69bb499](https://github.com/Jubstaaa/prosbase-v2/commit/69bb499d667d1c712327cbd416f693f7f9aa6904))
- **web:** add option icons to all selects (flags, logos, champions, players) ([5ad8fd1](https://github.com/Jubstaaa/prosbase-v2/commit/5ad8fd12a1a7222ce54bf2a797bb7853799e9a6e))
- **web:** add placeholder OpenGraph images ([480e4aa](https://github.com/Jubstaaa/prosbase-v2/commit/480e4aa79a8b89de04e48b46cede9d44bc64172f))
- **web:** add start icons to select triggers across filters ([8af9223](https://github.com/Jubstaaa/prosbase-v2/commit/8af92236f9981abee6200785b6ca6729554cbc27))
- **web:** add world/region icons to placement cards ([22ae802](https://github.com/Jubstaaa/prosbase-v2/commit/22ae802d345f9b0eab985e86b0903fac0118af61))
- **web:** DMG bar and stat icons on probuild scoreboard rows ([8e15faa](https://github.com/Jubstaaa/prosbase-v2/commit/8e15faac5b2dde097495579ef97c4f743bfaafaa))
- **web:** emit indexable player tab sub-routes in sitemap ([60e319c](https://github.com/Jubstaaa/prosbase-v2/commit/60e319c93eb9e9c3b20ad9172ef28331902fc16d))
- **web:** Load More on probuilds feed; remove unused useInfiniteScroll hook ([63cee10](https://github.com/Jubstaaa/prosbase-v2/commit/63cee10cfd3307ebb8f4e883bb59f7be88b65d03))
- **web:** make build/summary tabs full-width ([6a59158](https://github.com/Jubstaaa/prosbase-v2/commit/6a59158526e9f7a71c1dbebdbf85627fa4dc10c5))
- **web:** numbered pagination for dashboard list pages ([9dea31a](https://github.com/Jubstaaa/prosbase-v2/commit/9dea31a802e1830520ab0c670c8d25ec91cfb0b5))
- **web:** player tabs as nested routes with link tab bar ([6e9f7c5](https://github.com/Jubstaaa/prosbase-v2/commit/6e9f7c51f4b6bf88bfac6ef01dc9dc65f240a83d))
- **web:** render option imageUrl icon in AsyncSelect trigger ([a0f0188](https://github.com/Jubstaaa/prosbase-v2/commit/a0f018823145f23e1b534860faad1bff9a48b1bd))
- **web:** replace scroll-triggered loading with Load More on public pages ([36dcd46](https://github.com/Jubstaaa/prosbase-v2/commit/36dcd46fd02ce1ff59f246f875a95fccaea1e4ae))
- **web:** shared team overview block on probuild scoreboard ([a8381ca](https://github.com/Jubstaaa/prosbase-v2/commit/a8381ca522125b3ec811016220039dbc27448513))
- **web:** show champion class icon on list + class/abilities on detail ([8ff8b91](https://github.com/Jubstaaa/prosbase-v2/commit/8ff8b918a196c0667ffea7a0c8322b6df7088820))
- **web:** show region crests in probuilds, ghosts and live-game filters ([5b3c9cc](https://github.com/Jubstaaa/prosbase-v2/commit/5b3c9cc2537bdefc966398510817052f54f486ac))
- **web:** single combined match summary above scoreboard ([16e5f05](https://github.com/Jubstaaa/prosbase-v2/commit/16e5f055d3d77f1cdf46d8a503788c36455547fc))
- **web:** update head meta on SPA navigation via /api/meta ([66a38ae](https://github.com/Jubstaaa/prosbase-v2/commit/66a38aec8a1f5574e0c575fe8f5a206d3a29c8dc))

### Bug Fixes

- **admin:** cache-bust admin me request to bypass stale CDN cache ([6a9fcef](https://github.com/Jubstaaa/prosbase-v2/commit/6a9fceffcd338b0aa90274799bf33f3ca15a73c7))
- **admin:** send no-store on all admin responses to stop CDN caching auth state ([5a9be36](https://github.com/Jubstaaa/prosbase-v2/commit/5a9be3608ae84ade5ccfe82b884b547bd8e976b5))
- **admin:** use SameSite=None Secure cookie in production for cross-site auth ([6ba1eb4](https://github.com/Jubstaaa/prosbase-v2/commit/6ba1eb4586cce69825e7565192984975d93e9948))
- **api:** guard nullable team/league name in meta loaders ([cac9c94](https://github.com/Jubstaaa/prosbase-v2/commit/cac9c942e1129d43c9f261249cab3bee14c2b9de))
- **dashboard:** update auth cache on login so guard redirects to dashboard ([c0b4eff](https://github.com/Jubstaaa/prosbase-v2/commit/c0b4effeb210ce5f76abad5841803389feecaba6))
- index player pentakills only when summoners present too ([a714e6d](https://github.com/Jubstaaa/prosbase-v2/commit/a714e6d68b704007b8fd93b7cd13d8af54a56bea))
- **probuilds:** correct game duration using minutes + seconds remainder ([f70dd13](https://github.com/Jubstaaa/prosbase-v2/commit/f70dd130912e2bdd642a049b4eda56981b424126))
- **stats:** backfill full esports history (no start-date floor) ([1827b51](https://github.com/Jubstaaa/prosbase-v2/commit/1827b5188397798fec99cf30ac089620a7ad3b5b))
- **web:** always show Live Game tab, disabled when player not in a live game ([199bb00](https://github.com/Jubstaaa/prosbase-v2/commit/199bb00d9686f53f58631efaa18ccff4ad581c1b))
- **web:** place gold next to center bar in match summary ([5a66841](https://github.com/Jubstaaa/prosbase-v2/commit/5a668418c161bcab4de0e6c764ecf9f6595b51dc))
- **web:** region crest + all-roles placement icons, hide summary in live game ([dd89578](https://github.com/Jubstaaa/prosbase-v2/commit/dd8957874ef68f397255d30aada52430c1399337))
- **web:** use official Prosbase brand logo ([cce2f79](https://github.com/Jubstaaa/prosbase-v2/commit/cce2f79bb9a8ef6c8efdca713639efaabc238165))

### Performance Improvements

- **web:** lazy-load pentakill iframes; drop duplicate empty-state heading ([6d5f59d](https://github.com/Jubstaaa/prosbase-v2/commit/6d5f59d1615e2eac14ab7e7e4f17965887094f31))

## [0.1.8](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.7...desktop-v0.1.8) (2026-04-02)

### Features

- add SITE_URL constant, use it for chat player links instead of hardcoded prosbase.com ([a312bb9](https://github.com/Jubstaaa/prosbase-v2/commit/a312bb9d1a13edf53731365bad91cc60af217260))

### Bug Fixes

- **api:** fetch ALL pro players in game from DB, not just scan list ([711e4a5](https://github.com/Jubstaaa/prosbase-v2/commit/711e4a5a0110296f08014a920a3db765104edee2))
- **overlay:** exact border widths for HUD/minimap, replace absolute poll with flex 3-col layout ([dfda416](https://github.com/Jubstaaa/prosbase-v2/commit/dfda416b52209a070ad74d879251d5ebb53f87fb))

## [0.1.7](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.6...desktop-v0.1.7) (2026-04-02)

### Bug Fixes

- **desktop:** use full game data for chat messages and title, show all pro players ([6ad1cfa](https://github.com/Jubstaaa/prosbase-v2/commit/6ad1cfaaf2d537ee7f1882a1f79b1ca42c416d28))

## [0.1.6](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.5...desktop-v0.1.6) (2026-04-02)

### Bug Fixes

- **desktop:** keep old game running during poll, only kill LoL when new game starts ([5ca45bd](https://github.com/Jubstaaa/prosbase-v2/commit/5ca45bd3ef322cf65fa6c379ba6cbff3f76cfcb7))

## [0.1.5](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.4...desktop-v0.1.5) (2026-04-02)

### Bug Fixes

- **api:** increase overlay state TTL to 2 hours ([509a916](https://github.com/Jubstaaa/prosbase-v2/commit/509a916b9f1370ca73c391f2be8580615de823fd))
- **desktop:** refresh overlay state on each game monitor tick to prevent Redis TTL expiry ([6ff2a71](https://github.com/Jubstaaa/prosbase-v2/commit/6ff2a711808d6d44a9ac32e443867db213074612))
- **desktop:** wait 3 minutes after game ends for spectator delay before next poll ([8e2d57b](https://github.com/Jubstaaa/prosbase-v2/commit/8e2d57bcd5331e1294c7975efc6bb8b57d590d6a))
- overlay border alignment for HUD/minimap, add LoL settings to README ([d53997a](https://github.com/Jubstaaa/prosbase-v2/commit/d53997af833c2fed1a15154fe034f41dbd7465e2))
- overlay border inline styles, add Vanguard requirement to README ([167da42](https://github.com/Jubstaaa/prosbase-v2/commit/167da420ad3cef03631b29ecf1a7373dc0070691))

## [0.1.4](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.3...desktop-v0.1.4) (2026-04-02)

### Bug Fixes

- **ci:** add concurrency group to deploy workflow to prevent parallel deploys ([5e45cf7](https://github.com/Jubstaaa/prosbase-v2/commit/5e45cf794034e912807027c64e7d33e3aef71ba2))
- **desktop:** direct exe launch on Windows with detailed error logging ([3466be6](https://github.com/Jubstaaa/prosbase-v2/commit/3466be63b428dc16c6136a2c0481d387641be374))
- **overlay:** remove content-box sizing, use overflow-hidden on team containers ([dc44cdd](https://github.com/Jubstaaa/prosbase-v2/commit/dc44cddf4b0169b751422fb9e91d55a95c1ccea5))

## [0.1.3](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.2...desktop-v0.1.3) (2026-04-02)

### Bug Fixes

- **desktop:** write spectate bat to temp dir, use start command for LoL on Windows ([18c5288](https://github.com/Jubstaaa/prosbase-v2/commit/18c5288eebc833239ffdb76c1ed2fed07555c64e))
- **overlay:** also override main wrapper bg and min-height for transparency ([664108c](https://github.com/Jubstaaa/prosbase-v2/commit/664108cba68e8e4f57f57b1c3ac6c2bb72dfa375))
- **overlay:** clear bg on all parent wrappers (main, root div, bg-background) ([ff7146e](https://github.com/Jubstaaa/prosbase-v2/commit/ff7146e83adc806382a67d3484364665d6301d10))
- **overlay:** force transparent bg with !important to override Tailwind base ([e305de2](https://github.com/Jubstaaa/prosbase-v2/commit/e305de29071e0ab6b0e0b18832277c6daaa25b2f))
- **overlay:** use CSS class overlay-mode for transparent bg instead of JS hacks ([12c8dcf](https://github.com/Jubstaaa/prosbase-v2/commit/12c8dcf6716b7dcde843b9b2577e675b42c09957))

## [0.1.2](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.1...desktop-v0.1.2) (2026-04-02)

### Bug Fixes

- title update channel name, Windows spectator, overlay transparency ([6a771ce](https://github.com/Jubstaaa/prosbase-v2/commit/6a771ce2c25f0f8de15474cfed0714178738b8a2))

## [0.1.1](https://github.com/Jubstaaa/prosbase-v2/compare/desktop-v0.1.0...desktop-v0.1.1) (2026-04-02)

### Bug Fixes

- **desktop:** use cmd /c start on Windows to avoid access denied ([fc4ef02](https://github.com/Jubstaaa/prosbase-v2/commit/fc4ef026f1d45b8cb21f096a41d06b9279314c5c))

## 0.1.0 (2026-03-31)

### Features

- add admin dashboard, fix probuilds build path, stat shards, team slugs ([c30c344](https://github.com/Jubstaaa/prosbase-v2/commit/c30c3447479a89624837242b08393cd8863ded4a))
- add API endpoints, workers, and dev infrastructure ([8fd3568](https://github.com/Jubstaaa/prosbase-v2/commit/8fd35685f865f07eb209019b9515980411b10c2b))
- add auth, game monitor loop, and login to desktop app ([e8647c1](https://github.com/Jubstaaa/prosbase-v2/commit/e8647c13098f6e0eecb2d011214e90722f3b3c32))
- add desktop stream manager, legal pages, and live active games API ([e7f2525](https://github.com/Jubstaaa/prosbase-v2/commit/e7f2525e5c2699e818bb3a7351e9e9d7dc53dc73))
- add esports sync worker and auto-seed ([5aacefc](https://github.com/Jubstaaa/prosbase-v2/commit/5aacefcab1779cc2bef3134324a89f03717af66a))
- add isActive to leagues, filter retired/disbanded in listing APIs ([b4de0c1](https://github.com/Jubstaaa/prosbase-v2/commit/b4de0c1fd7a1e7d314994e0aac3defd7bf4fdc3c))
- add mobile menu drawer, fix wiki image URLs, expand country map ([5b470a8](https://github.com/Jubstaaa/prosbase-v2/commit/5b470a8344c379e43444052e9bc482edb5e4ee9e))
- add probuilds and live game endpoints ([1267cd6](https://github.com/Jubstaaa/prosbase-v2/commit/1267cd664f61f2fc431b9c1ae5975826cea5c4af))
- add production Docker setup ([045d56a](https://github.com/Jubstaaa/prosbase-v2/commit/045d56aaae907839919432863433fb7d72b29157))
- add release-it for automatic desktop versioning and changelog ([d46f277](https://github.com/Jubstaaa/prosbase-v2/commit/d46f2779486b02c11f81001110dd844bc1e1b8eb))
- add roleBoundItem support (Season 2025 role-bound free item) ([7b19dd2](https://github.com/Jubstaaa/prosbase-v2/commit/7b19dd2ec1f3c6c1b5cdbd6db96a00b4c2896480))
- **admin:** add manual player management ([2f45d88](https://github.com/Jubstaaa/prosbase-v2/commit/2f45d8869a7ebcecc9b054d00c6cde0057ac220c))
- **admin:** add pentakill videos management ([88cb2f4](https://github.com/Jubstaaa/prosbase-v2/commit/88cb2f48737f5253bd047812f76e1a26328d2348))
- **api:** scan all regions for active pro games sorted by LP ([e3e81f9](https://github.com/Jubstaaa/prosbase-v2/commit/e3e81f97bbcebd097f9f317790ea8b83e90e79b6))
- **champions:** replace region select with region bar in champion probuilds ([deaf748](https://github.com/Jubstaaa/prosbase-v2/commit/deaf748f154ed040ac8fac8b0af30b0314a48ced))
- **dashboard:** add pentakill videos page ([e5ab03c](https://github.com/Jubstaaa/prosbase-v2/commit/e5ab03cc0ae947fa3f899b955c57909ba29c5405))
- **data:** add unmatched pentakill videos csv ([8de9979](https://github.com/Jubstaaa/prosbase-v2/commit/8de9979996822c6856200157eb09c136ecee79c1))
- **desktop:** persist auth token, overlay localStorage sync ([a78f3ce](https://github.com/Jubstaaa/prosbase-v2/commit/a78f3ce9d966ebfc0a00062af39362a10922744e))
- **docker:** add migrate service for automatic db schema push ([47bc1d2](https://github.com/Jubstaaa/prosbase-v2/commit/47bc1d23ffb4c5b639cd49809c50432167d28d91))
- **esports-sync:** improve nationality and country code handling ([dae9620](https://github.com/Jubstaaa/prosbase-v2/commit/dae96208b663825f4d95798297a1431681429859))
- extract SocialLinks component, add leaguepedia link to teams ([a879e24](https://github.com/Jubstaaa/prosbase-v2/commit/a879e246e58a2dbf3018e42e0034f4fc4ccf0657))
- **filters:** add async multi-select leaderboard filters ([58a0348](https://github.com/Jubstaaa/prosbase-v2/commit/58a034874a7bd3f724195ba2094c15fc027892ff))
- full UI rebuild, event-driven workers, production Docker setup ([70e255f](https://github.com/Jubstaaa/prosbase-v2/commit/70e255f4f434a854cd07c774f542928b4af4b42b))
- **ghosts:** replace region select with region bar ([840a0aa](https://github.com/Jubstaaa/prosbase-v2/commit/840a0aa4ab9ff9d14a4ce41afaafa827fe9812f1))
- initialize monorepo with turborepo ([8f1d96c](https://github.com/Jubstaaa/prosbase-v2/commit/8f1d96c1cb297b3c435944af6829705fbc6206c6))
- **leagues:** add isOfficial field, sync all leagues, filter unofficial in API ([62206c0](https://github.com/Jubstaaa/prosbase-v2/commit/62206c088b04fb61bfee3a0801b79cfb43cb4f71))
- **leagues:** remove isActive, remove users table, sort leagues by team count ([8f27dca](https://github.com/Jubstaaa/prosbase-v2/commit/8f27dcaa8ee7dabea506e1c8752a14ea8fb698c1))
- **live-game:** only show ranked solo games and update empty message ([889d8ea](https://github.com/Jubstaaa/prosbase-v2/commit/889d8ea0dea8f2dc44b624fc85a7ccc759bf83f7))
- Master+ ghost discovery and ghost players page ([fa53046](https://github.com/Jubstaaa/prosbase-v2/commit/fa530461462a4971074f63042ce4da821b6dfe8b))
- match old StreamApp chat format and vote command ([580103e](https://github.com/Jubstaaa/prosbase-v2/commit/580103e2a0d2ea9a64171b0987e3dcc895a9330b))
- **media:** move player fallbacks to spaces ([d6658e4](https://github.com/Jubstaaa/prosbase-v2/commit/d6658e4cbe408edb8c10386295dccf95f068eadf))
- move overlay to web app with key protection ([90600f9](https://github.com/Jubstaaa/prosbase-v2/commit/90600f972a7ec449b0e25b93169d31123cb50b48))
- overlay window + web overlay page + API overlay state ([c1983bd](https://github.com/Jubstaaa/prosbase-v2/commit/c1983bd7850f93b884b49585a44a84e90347d43b))
- **overlay:** exact replica of old StreamApp overlay with player cards ([df211a7](https://github.com/Jubstaaa/prosbase-v2/commit/df211a76311f7952764af104c92131eef9b7545e))
- **overlay:** replicate exact old StreamApp overlay design with fixed pixel widths ([663e84b](https://github.com/Jubstaaa/prosbase-v2/commit/663e84b6193566093183eb0ab77e82c0bd7c7a13))
- **player:** add h-fit to social links grid ([5715a7a](https://github.com/Jubstaaa/prosbase-v2/commit/5715a7a196789957504f44ae0d98f3cd29f7e5d3))
- **player:** add overview accounts and live precheck ([d3cbc4b](https://github.com/Jubstaaa/prosbase-v2/commit/d3cbc4bbefcfc07b9fd858bb326525dc3e566a93))
- **player:** conditionally render overview summary and update stream ([466def2](https://github.com/Jubstaaa/prosbase-v2/commit/466def2b4f396010eea43d0f4d7f679fb5116986))
- **player:** conditionally render player details and tabs ([bd37aa8](https://github.com/Jubstaaa/prosbase-v2/commit/bd37aa80a746e84b98ed4c1d8215cd027932c693))
- **player:** conditionally render stream card and adjust layout ([4bdf0b5](https://github.com/Jubstaaa/prosbase-v2/commit/4bdf0b52d49310ef93ea34936e42475b13c4256c))
- **player:** disable icons in placement cards by default ([433bc3d](https://github.com/Jubstaaa/prosbase-v2/commit/433bc3da060422bfe730a3bcc8114a6188772d5b))
- **player:** display icons for roles, countries, and regions in ([2eaf36e](https://github.com/Jubstaaa/prosbase-v2/commit/2eaf36eaa415a8909c955425af8f8b39ce74b810))
- **player:** display player creation date in overview ([99a23ce](https://github.com/Jubstaaa/prosbase-v2/commit/99a23ce1e6ca176bcd63e7efc0b9cfc9059e688e))
- **player:** extract stream source logic and handle twitch links ([6df59d3](https://github.com/Jubstaaa/prosbase-v2/commit/6df59d3d1234ce22de42c939fe3aace74900f4e3))
- **players:** add TikTok to social media fields ([48f55c2](https://github.com/Jubstaaa/prosbase-v2/commit/48f55c21fac1e2078aac433bcb04d890c2162aee))
- **player:** show overview tab when hasStream and no summoners ([b69b0a1](https://github.com/Jubstaaa/prosbase-v2/commit/b69b0a19f409f106405a86b738e85f493ac296e3))
- **player:** use ddragon utility for profile icon urls ([8626c7e](https://github.com/Jubstaaa/prosbase-v2/commit/8626c7ed455c13746e34a1200775e988ad5dd61c))
- **probuilds:** improve summary scoreboard UI - objectives always visible, player photos, tagLine, fix ghost mode ([c007a41](https://github.com/Jubstaaa/prosbase-v2/commit/c007a4130f93cc5d59c0cf4bf9f79fc7e407b0a2))
- **probuilds:** replace region select with button bar matching leaderboard style ([a5b3c97](https://github.com/Jubstaaa/prosbase-v2/commit/a5b3c970a76994ff6c22a48b3c43da69a09c0051))
- **probuilds:** use getPlayerImage for ghost fallback in scoreboard and listing row ([fa4096a](https://github.com/Jubstaaa/prosbase-v2/commit/fa4096aea46eba62e6012be9115b195df7093385))
- **records:** add season archive management ([d380250](https://github.com/Jubstaaa/prosbase-v2/commit/d38025026f918cf4729fffa1d385458ec0cf8ace))
- **search:** retain previous search results when new search is loading ([f5d5f72](https://github.com/Jubstaaa/prosbase-v2/commit/f5d5f72074969b494b30a80270cac673dbcc3b75))
- sort players by LP, teams by league level, add league level field ([b7bd561](https://github.com/Jubstaaa/prosbase-v2/commit/b7bd56114986618cb2da7a9b6a677e21bb5a3d90))
- **streams:** implement interactive stream player with preview ([452e542](https://github.com/Jubstaaa/prosbase-v2/commit/452e5421cf5b261196b51eb057299e2896bfd02b))
- **team-detail:** make team name and short name container full width ([a79beaf](https://github.com/Jubstaaa/prosbase-v2/commit/a79beafd6dace3141215c505ed4ca1b560cf13f4))
- **teams:** add hasOrganization field, sort org teams first in listing ([667fdfd](https://github.com/Jubstaaa/prosbase-v2/commit/667fdfd04587e36689bd51f76156f912636964a3))
- **teams:** add isRenamed field, detect via OverviewPage vs _pageName, filter from API ([195519e](https://github.com/Jubstaaa/prosbase-v2/commit/195519e4249e48cd4d9eaa8bf5c15e779dcd6f8c))
- **teams:** add isRenamed from RenamedTo field, filter renamed teams in API ([9a87dbb](https://github.com/Jubstaaa/prosbase-v2/commit/9a87dbb77935b01c8d119fde01884c8f9f8ff3f7))
- **teams:** restore logo resolve, add full social media fields (YouTube, Facebook, Instagram, etc) ([dbfc45e](https://github.com/Jubstaaa/prosbase-v2/commit/dbfc45e15dcab99c8bad4c5c54c119179aa65d58))
- **web:** add env-gated google analytics ([812a6d3](https://github.com/Jubstaaa/prosbase-v2/commit/812a6d3c10c35ed4b12592eb885260a1aacb9f7f))
- **web:** add icons for non-player roles ([dbe65ae](https://github.com/Jubstaaa/prosbase-v2/commit/dbe65ae0c542c704886a5c22b91370be90504a89))
- **web:** add league filter to teams page ([382addf](https://github.com/Jubstaaa/prosbase-v2/commit/382addfa885171176d245c4c377ba5528d2bda13))
- **web:** add live pulse component ([0b59911](https://github.com/Jubstaaa/prosbase-v2/commit/0b599113af1d0203ab6387dd94a3a3fccbc03937))
- **web:** add referrerPolicy no-referrer to all images ([05ec42a](https://github.com/Jubstaaa/prosbase-v2/commit/05ec42a3a289468b1ec16a635a5e3c71c1c5c952))
- **web:** add router scroll restoration component ([987b48f](https://github.com/Jubstaaa/prosbase-v2/commit/987b48f39474c15ee9b4cf032268e8d902974d42))
- **web:** add w-fit to social links container ([0dff37e](https://github.com/Jubstaaa/prosbase-v2/commit/0dff37edec9ea1997ca68af641c29663114bf3f2))
- **web:** align search page with listing ui ([11fdf00](https://github.com/Jubstaaa/prosbase-v2/commit/11fdf00fabc710baecf6d5c55693166b41a9741a))
- **web:** embed player pentakill videos ([b3b6901](https://github.com/Jubstaaa/prosbase-v2/commit/b3b69010efaa1c229f0c4f5f97f4a469ee069f7d))
- **web:** enrich league and team detail pages ([ef754b7](https://github.com/Jubstaaa/prosbase-v2/commit/ef754b7f7deab3ff2b4d7624fce53100d60dd768))
- **web:** improve manual player form controls ([42cc04e](https://github.com/Jubstaaa/prosbase-v2/commit/42cc04e1ce7ff7f926af8bdce95dfdfa9f48e515))
- **web:** modernize dashboard filters ([53e6bff](https://github.com/Jubstaaa/prosbase-v2/commit/53e6bffc70da64ec268e9c06a83f4a6f4ae985a3))
- **web:** modernize dashboard lists ([d429410](https://github.com/Jubstaaa/prosbase-v2/commit/d4294102a755faa48cb041860aa6ccf5bb48ba94))
- **web:** polish probuilds filters ([c81fab0](https://github.com/Jubstaaa/prosbase-v2/commit/c81fab00f4a0a8c922bf56dc2566de34401464b6))
- **web:** redesign frontend with HeroUI and sidebar layout ([bb882d1](https://github.com/Jubstaaa/prosbase-v2/commit/bb882d13f7ef704d1038facc37b64bf5008d63b8))
- **web:** redesign player detail tabs ([be82d2c](https://github.com/Jubstaaa/prosbase-v2/commit/be82d2cc8293ad72b9b32fe85b7ebc133ca101ac))
- **web:** reuse leaderboard rows in team detail ([09ed447](https://github.com/Jubstaaa/prosbase-v2/commit/09ed44770ee73055b2bc6057781d7696d92f9638))
- **web:** scaffold frontend SPA with all core pages ([bc4a991](https://github.com/Jubstaaa/prosbase-v2/commit/bc4a991eb3ec14c511aa9322c5263ceb26ea9a57))
- **web:** split sitemap into index and chunks ([20f6384](https://github.com/Jubstaaa/prosbase-v2/commit/20f63844680f69cea87df52e60648cf405324e41))
- **web:** split team roster by role type ([063fb5e](https://github.com/Jubstaaa/prosbase-v2/commit/063fb5e35a36d57f4025277151be8721d5655a16))
- **web:** unify dashboard summoners flow ([ebb6ced](https://github.com/Jubstaaa/prosbase-v2/commit/ebb6ced2924e3b40ed9b1f05071829b147b856b8))
- **web:** update social links component styling ([451fb42](https://github.com/Jubstaaa/prosbase-v2/commit/451fb423b35acf7d1d08425df6e91fd8607abcdf))
- **web:** use async select in live game form ([cb5112b](https://github.com/Jubstaaa/prosbase-v2/commit/cb5112b0d33da0a5acdeafc30f4f8cc89051f5cc))
- **web:** use carousels for league and account lists ([30eb4cb](https://github.com/Jubstaaa/prosbase-v2/commit/30eb4cbec3b85a2cb4790a13ff4ea6c7c1a46ff0))
- **web:** use lucide icons in filters and player ([52d40c2](https://github.com/Jubstaaa/prosbase-v2/commit/52d40c26440ed3cd3326d470b8c33f197a73bdba))
- Windows support + GitHub Actions release workflow ([05a858c](https://github.com/Jubstaaa/prosbase-v2/commit/05a858c9b9c07f936063e1377d23b42ed5142b3d))
- **worker:** add continuous summoner refresh ([6a22380](https://github.com/Jubstaaa/prosbase-v2/commit/6a2238087d96a558d6b26d43bfc92fe878dced46))
- **worker:** add manual esports sync runner ([b1d74d5](https://github.com/Jubstaaa/prosbase-v2/commit/b1d74d5169394fe1ae27a37beef70143ab26ac34))
- **worker:** remove retired/disbanded/date filters from esports sync ([9782f05](https://github.com/Jubstaaa/prosbase-v2/commit/9782f051f9e3bf9dbd3cc4f16c01c025b5876387))

### Bug Fixes

- add ADMIN_PASSWORD, JWT_SECRET, CORS_ORIGIN to API docker-compose env ([bd327d8](https://github.com/Jubstaaa/prosbase-v2/commit/bd327d81256ffa9cda866ce223e5fc0922772e69))
- add missing resolveImageUrls function and fix wikiImageUrl format ([1e8d348](https://github.com/Jubstaaa/prosbase-v2/commit/1e8d348cc9e8a23c4c4f7fa73e11b73385bfdceb))
- **admin:** repair manual player creation ([846637c](https://github.com/Jubstaaa/prosbase-v2/commit/846637cf02a4552d27bdd540dc9d9e9a4c265b9d))
- **api:** avoid sharp boot crash ([f87e9e1](https://github.com/Jubstaaa/prosbase-v2/commit/f87e9e177a06c239bafcf8e70d5b67ea7b2a6339))
- **api:** bundle linux sharp runtime ([4fd9276](https://github.com/Jubstaaa/prosbase-v2/commit/4fd9276bf05d0c4d900c57ddc7246c457d18db48))
- **api:** clean unused imports in active-games service ([51dee9c](https://github.com/Jubstaaa/prosbase-v2/commit/51dee9c38ed31974edd8bd6a4f83b5c34f857914))
- **api:** compare apex peaks by lp ([5c8025d](https://github.com/Jubstaaa/prosbase-v2/commit/5c8025d972fa73eba68e8047e19826d147275281))
- **api:** copy workspace dependencies in runtime image ([bc0cc2b](https://github.com/Jubstaaa/prosbase-v2/commit/bc0cc2b1878a6c87ff2016774f56a17f6ab5af01))
- **api:** correct argument order in checkLiveGame call ([e93c1d5](https://github.com/Jubstaaa/prosbase-v2/commit/e93c1d5dd89c9bdb6a89915c992f8c0832f58aeb))
- **api:** correct filtered player placements ([bebbdb2](https://github.com/Jubstaaa/prosbase-v2/commit/bebbdb24cc06b2896dce009a83b1ef3060e5dcd5))
- **api:** filter retired players from search ([cacf0c2](https://github.com/Jubstaaa/prosbase-v2/commit/cacf0c2469af35b7ea6da670ccf640ecb4482314))
- **api:** hide deceased players from public views ([1d601ef](https://github.com/Jubstaaa/prosbase-v2/commit/1d601ef95755b49d2023c7fac0f4895c22e9b625))
- **api:** keep fandom slugs on manual merges ([af75bca](https://github.com/Jubstaaa/prosbase-v2/commit/af75bcab9ba54ce9d30af6d1635fd7625e429c4f))
- **api:** limit to top 100 summoners by LP to avoid proxy timeout ([118a7d2](https://github.com/Jubstaaa/prosbase-v2/commit/118a7d2e15f196853202c199d3164bd719d4133f))
- **api:** preserve bun package store in runtime ([4d86ca4](https://github.com/Jubstaaa/prosbase-v2/commit/4d86ca43971a944a593669e988c959424ddc86bb))
- **api:** reduce batch size to 10 to avoid Riot API rate limit timeout ([ad019d4](https://github.com/Jubstaaa/prosbase-v2/commit/ad019d47733c43b1720c0b2e67b3311e56923662))
- **api:** reduce summoner limit to 50 and increase idle timeout to 30s ([271d6f4](https://github.com/Jubstaaa/prosbase-v2/commit/271d6f4782906c2431bc9623c1af6309df4ef3f6))
- **api:** require admin auth envs ([209ee55](https://github.com/Jubstaaa/prosbase-v2/commit/209ee55b1379549e00b5396514247126597e9a80))
- **api:** resolve live game by riot id ([db41fd5](https://github.com/Jubstaaa/prosbase-v2/commit/db41fd511aee1474faa265baef6c35101e400f84))
- **api:** restore 12min game length filter for spectator ([9b27593](https://github.com/Jubstaaa/prosbase-v2/commit/9b27593bc955ff4f6a9926568dd53b96a92d842b))
- **api:** rewrite active games endpoint with region filter and batch limits ([213c534](https://github.com/Jubstaaa/prosbase-v2/commit/213c5344204482a8a7a5f092393e9778500175a2))
- **api:** scan all team players with no limit, sorted by LP desc ([d28582c](https://github.com/Jubstaaa/prosbase-v2/commit/d28582caab7f9dcec009a3dc7c141986397d5298))
- **api:** scan only Challenger+Grandmaster team players, batch 20 with 200ms delay ([84f5ca7](https://github.com/Jubstaaa/prosbase-v2/commit/84f5ca793bfece270e81f49400a79ce71be55813))
- **api:** show retired players in public views ([b21260c](https://github.com/Jubstaaa/prosbase-v2/commit/b21260c4d8ffdf2bbe0bf6cc8d15497ed08cb035))
- **api:** use archives for player peak overview ([2c146a5](https://github.com/Jubstaaa/prosbase-v2/commit/2c146a5d582def0d8d9c665f933f7080ad935155))
- **api:** use fixRole mapping for probuilds role filter ([4bc509c](https://github.com/Jubstaaa/prosbase-v2/commit/4bc509c5ce7cdc44dc4b90f54171d9bdcbfd07b1))
- **api:** use uppercase region codes matching DB format (EUW not euw1) ([3a8ca59](https://github.com/Jubstaaa/prosbase-v2/commit/3a8ca5987cd05040e8e1bf52f6c354f9ba5ea420))
- **ci:** avoid deploy container recreate race ([ef11523](https://github.com/Jubstaaa/prosbase-v2/commit/ef1152330a8eecc381596a6a9d9ca7164ef8f550))
- **deploy:** pass spaces env to api ([4fb5311](https://github.com/Jubstaaa/prosbase-v2/commit/4fb5311c0a32ac57fde5dd27dc9dbec7c90c3cb1))
- **desktop:** add syncOverlay to all useCallback deps that use it ([c2e9f9b](https://github.com/Jubstaaa/prosbase-v2/commit/c2e9f9be4b7ab9a0e0bc1eef7a60269a1a13907b))
- **desktop:** add syncOverlay to handleBotEvent deps so overlay state updates ([69ba19b](https://github.com/Jubstaaa/prosbase-v2/commit/69ba19b51247c87b413a7bdf380c9fa26c46c07c))
- **desktop:** don't sync idle poll to overlay, only active/ended ([3a70425](https://github.com/Jubstaaa/prosbase-v2/commit/3a7042573a289ebd20befe1113c3959a4c64f62b))
- **desktop:** increase fetch_active_games timeout to 30s ([9878328](https://github.com/Jubstaaa/prosbase-v2/commit/98783288a065270aa2dd0f7fbbada5657b2f7c01))
- **desktop:** logout to login screen on auth token expiry ([1db5833](https://github.com/Jubstaaa/prosbase-v2/commit/1db5833a45a3bec38c96093ff6bf372b88cbc369))
- **desktop:** random winner on 0 votes or tie in poll ([9a50dcc](https://github.com/Jubstaaa/prosbase-v2/commit/9a50dccc71260796d19e5be2d424b5ebf7e3c524))
- **desktop:** URL-decode auth token from set-cookie header ([432e41c](https://github.com/Jubstaaa/prosbase-v2/commit/432e41c3d66636f9e73b3947e8bb66fa97b3ef27))
- **desktop:** use riot_launched env + UseRads + GameBaseDir for macOS spectator ([fa19ca4](https://github.com/Jubstaaa/prosbase-v2/commit/fa19ca436a0d1432d80986b3dcf76c9d12e64d74))
- **docker:** copy all workspace package.json files for frozen lockfile ([f99da42](https://github.com/Jubstaaa/prosbase-v2/commit/f99da4208ab12d21d65b4a24ed64af64ffc6e7ac))
- **docker:** remove --production flag causing lockfile freeze ([f6214e1](https://github.com/Jubstaaa/prosbase-v2/commit/f6214e16fa139ec57e591f6aa2e248d51ea68109))
- **docker:** remove frozen-lockfile flag for bun version compatibility ([50df20b](https://github.com/Jubstaaa/prosbase-v2/commit/50df20b16d79a0cd264792d82873d85bed99a92c))
- **docker:** set workdir to packages/db for drizzle config resolution ([f96c41b](https://github.com/Jubstaaa/prosbase-v2/commit/f96c41bdc23e2e3a7db9da4619ae91ca2ee0857f))
- **docker:** simplify dockerfiles for proper workspace resolution ([6259226](https://github.com/Jubstaaa/prosbase-v2/commit/6259226883a153566191150dc93ad2deccad352d))
- **filters:** keep portal select interactive ([94c5497](https://github.com/Jubstaaa/prosbase-v2/commit/94c5497fc8d5c57466f39db390d17f57fe9a8362))
- **filters:** render async select as portal popover ([71998c0](https://github.com/Jubstaaa/prosbase-v2/commit/71998c018354ba842448f197b76129be0b8fefd6))
- **filters:** tighten select option spacing ([7477f4b](https://github.com/Jubstaaa/prosbase-v2/commit/7477f4b111cf3e7ac7ea19e5a1ddca284efb9504))
- **ghosts:** sort by rank tier then LP, unranked last ([828a77a](https://github.com/Jubstaaa/prosbase-v2/commit/828a77ac25d7db2a9e7b81760fa766e2b51e2eaa))
- **ghosts:** sort by rank tier then LP, unranked last ([8203758](https://github.com/Jubstaaa/prosbase-v2/commit/82037581e4bbcdcbb973353942f416b7ef5f31e6))
- lazy DB connections and turbo dev setup ([35f05e1](https://github.com/Jubstaaa/prosbase-v2/commit/35f05e1b610949df9e0181a1a1e77d19b2f77d30))
- **leaderboard:** restore region and role filters ([61f5df3](https://github.com/Jubstaaa/prosbase-v2/commit/61f5df351c21a4ac6e1ea7ef33d55894e15b9be6))
- **live-game:** validate summoner before spectator check ([e641824](https://github.com/Jubstaaa/prosbase-v2/commit/e641824478ffa7227b3f7f723bfdfd00a51f8680))
- only cache online streams, replace twitch embed with thumbnail ([5c22187](https://github.com/Jubstaaa/prosbase-v2/commit/5c2218706eec23a926018e39e2ddfa246221f495))
- **overlay:** limit poll to 4 visible matches to fit 2-col grid layout ([e38c1b2](https://github.com/Jubstaaa/prosbase-v2/commit/e38c1b2bca472ffca48d57d1566d5037931d6acb))
- **player:** add leaderboard placements to overview ([80f7e02](https://github.com/Jubstaaa/prosbase-v2/commit/80f7e02df7e0433d4a3352a8c2cedc27f915b37a))
- **player:** correct overview peak calculations ([3d295d6](https://github.com/Jubstaaa/prosbase-v2/commit/3d295d62e36667c35239fa3c8ac65d8a8885d2b8))
- **player:** make overview peaks account-specific ([f7ed54a](https://github.com/Jubstaaa/prosbase-v2/commit/f7ed54a38e9581920c545f9c49701a354d3dcb16))
- **player:** move ranked overview into summary card ([6da56ea](https://github.com/Jubstaaa/prosbase-v2/commit/6da56eaee51e12a03620573d965fe47862b841c4))
- **probuilds:** add missing stat shard IDs 5010 5011 5013 to icon map ([43390a8](https://github.com/Jubstaaa/prosbase-v2/commit/43390a802ef7f4320cca37d04b4148503ed4a8f0))
- **probuilds:** fix rune filter, timeline ordering, and API timeout ([cf18b23](https://github.com/Jubstaaa/prosbase-v2/commit/cf18b233421312dfc685142da26a17d34a825430))
- **probuilds:** single line gameName[#tag](https://github.com/Jubstaaa/prosbase-v2/issues/tag)Line, ghost icon placeholder for player photos ([1f09d04](https://github.com/Jubstaaa/prosbase-v2/commit/1f09d04294d8096bc0ab81da618a70b3a3c1e8b3)), closes [gameName#tagLine](https://github.com/Jubstaaa/gameName/issues/tagLine)
- protect overlay state API with key, pass key from URL param only ([f67a8a4](https://github.com/Jubstaaa/prosbase-v2/commit/f67a8a4a15c59a342f53d851c173ea246bc26678))
- **records:** use peak rank for archives ([a0479a7](https://github.com/Jubstaaa/prosbase-v2/commit/a0479a7db62c860a1c8294a3736fbdb21b96a985))
- resolve schema mismatches and missing api endpoints ([23b69d3](https://github.com/Jubstaaa/prosbase-v2/commit/23b69d3ce80396f61321cf37ebce1c26f2fa2ddb))
- resolve worker and service runtime errors ([564034a](https://github.com/Jubstaaa/prosbase-v2/commit/564034acfd197db6a4c30cf374ec204665364aff))
- **riot-api:** add 15s timeout and rate limit retry to prevent stuck jobs ([5f7fb4e](https://github.com/Jubstaaa/prosbase-v2/commit/5f7fb4ef6b770b3d584469040f6fbb5d08faeba6))
- **riot-api:** filter match IDs to last 7 days to prevent queue backlog ([58a5449](https://github.com/Jubstaaa/prosbase-v2/commit/58a54497c3ba0c8d4c40aefb60ff37ce0d5da6a4))
- spectator launch and game length filter ([4038bc1](https://github.com/Jubstaaa/prosbase-v2/commit/4038bc1a314a34f0456845e8cbc7d47f3049ee37))
- standardize API responses and fix esports image URLs ([ef8a6de](https://github.com/Jubstaaa/prosbase-v2/commit/ef8a6deb3608254544c8f2e24289b9196135949d))
- **sync:** IsDisbanded is numeric not string, use !!t.IsDisbanded ([9389abb](https://github.com/Jubstaaa/prosbase-v2/commit/9389abbc0daffc135416d3d09bd19241118b56e7))
- **sync:** IsOfficial is also numeric boolean, use !!l.IsOfficial ([49b7d66](https://github.com/Jubstaaa/prosbase-v2/commit/49b7d66b1b73c9a31cd4ddf973fc78475847623e))
- **sync:** IsRetired is numeric not string, use !!p.IsRetired ([8af95f2](https://github.com/Jubstaaa/prosbase-v2/commit/8af95f210d8c96e94905720c5d0df34f7cc5caa0))
- **sync:** replace undefined overviewPage variable with t.OverviewPage ([922e4e8](https://github.com/Jubstaaa/prosbase-v2/commit/922e4e8a4ea94426d1be5a5b5579911e63ff50ac))
- **teams:** normalize isRenamed check with slugify to handle underscore/space differences ([aca8a0b](https://github.com/Jubstaaa/prosbase-v2/commit/aca8a0bef7faffaf50e0cdaaac663c02594f47b8))
- use serial PK for leagues/teams/players and resolve Fandom images ([b29641e](https://github.com/Jubstaaa/prosbase-v2/commit/b29641e085c4b332c7140a061bccf3d6793e4983))
- **utils:** improve youtube embed url parsing and duration handling ([71fb082](https://github.com/Jubstaaa/prosbase-v2/commit/71fb082a8a1334f37ced1fe72ee61071779a86f0))
- **web:** avoid player peak fallback for selected account ([af0ef3f](https://github.com/Jubstaaa/prosbase-v2/commit/af0ef3fd5f10c7fd55dfd27f38f613edca93fe98))
- **web:** correct live game player labels ([ec3e01c](https://github.com/Jubstaaa/prosbase-v2/commit/ec3e01cee634eff6be635c87e07fd98fdf93112a))
- **web:** hide stale search results when cleared ([1b5a23d](https://github.com/Jubstaaa/prosbase-v2/commit/1b5a23d0c0eaf4836b473e91802e00c686738ad9))
- **web:** hide unranked team roster rows ([5e602af](https://github.com/Jubstaaa/prosbase-v2/commit/5e602afa30b427134bb18e816c826aeef7570435))
- **web:** improve non-player role icons ([138811b](https://github.com/Jubstaaa/prosbase-v2/commit/138811bc316e5094a36ce124c54b17c7498f60b1))
- **web:** increase virtuoso rendering buffers ([2dccb35](https://github.com/Jubstaaa/prosbase-v2/commit/2dccb35338ab5573b88554bebf2d88cc8cabae55))
- **web:** keep current rank tied to selected account ([5f389b2](https://github.com/Jubstaaa/prosbase-v2/commit/5f389b28bbd24d1c31e6608d5b7fa70cc777bc60))
- **web:** keep probuild filters visible while loading ([b480023](https://github.com/Jubstaaa/prosbase-v2/commit/b480023ec2950b98985ac7f27c328bdbf75a9cce))
- **web:** keep unrated team roster rows visible ([d11881b](https://github.com/Jubstaaa/prosbase-v2/commit/d11881b53a49c1799c073aa2bd074f7561c78914))
- **web:** pass ddragon version to player overview ([f6a346f](https://github.com/Jubstaaa/prosbase-v2/commit/f6a346ff97d2a62769b3d0d9157b6993228c802c))
- **web:** raise async select popovers above modals ([11d01ee](https://github.com/Jubstaaa/prosbase-v2/commit/11d01eec23cb9d7024f5bba528179b629b9160ad))
- **web:** refine streamer role icon ([1129272](https://github.com/Jubstaaa/prosbase-v2/commit/112927285bcf7f9c13825da3e22fb69b80a4ce9c))
- **web:** refine team league carousels ([5012abb](https://github.com/Jubstaaa/prosbase-v2/commit/5012abb0a71c951e797cebe7a7f812480b4e9e45))
- **web:** restore dashboard virtual lists ([e96d9c8](https://github.com/Jubstaaa/prosbase-v2/commit/e96d9c8bab02a4c7797300beab74ee59bd31927a))
- **web:** restore leaderboard filter option renders ([7793c65](https://github.com/Jubstaaa/prosbase-v2/commit/7793c65774b44b4cfd975aee09cc5e23bf1dcc27))
- **web:** restore legacy redirects and dashboard paging ([4d0cb6c](https://github.com/Jubstaaa/prosbase-v2/commit/4d0cb6c7fefe0478c0e16c96d3bb521919c9e5f3))
- **web:** restore manual players infinite query ([aeab12e](https://github.com/Jubstaaa/prosbase-v2/commit/aeab12e3f77969acab53398dcf51157f7352e8db))
- **web:** restore player page hook order ([bb91060](https://github.com/Jubstaaa/prosbase-v2/commit/bb91060b3d1359e51e1d677bdb87b2ceea2e0a91))
- **web:** restore youtube embeds on player page ([d139023](https://github.com/Jubstaaa/prosbase-v2/commit/d13902368208507b0d90aa4668c194b7f3223948))
- **web:** run seo generation in docker build ([b7e3d0a](https://github.com/Jubstaaa/prosbase-v2/commit/b7e3d0a61427be4664b611d014a9fccb10665d43))
- **web:** scope ddragon version inside overview card ([6cfd229](https://github.com/Jubstaaa/prosbase-v2/commit/6cfd2292d5b2a2e6e530e0eab710688214153d6e))
- **web:** simplify search entry points ([7bb1254](https://github.com/Jubstaaa/prosbase-v2/commit/7bb1254caa103a42152dd44ca45de52e589f5127))
- **web:** skip empty admin list filters ([f091d62](https://github.com/Jubstaaa/prosbase-v2/commit/f091d62f6a4f56c8156d944bec52e53f33f124db))
- **web:** stabilize dashboard modals and virtual lists ([36bf165](https://github.com/Jubstaaa/prosbase-v2/commit/36bf165fad947a1ebb84ec5239d5fe28e77463f8))
- **web:** stabilize ddragon version usage ([0519b85](https://github.com/Jubstaaa/prosbase-v2/commit/0519b852acc145fb8c53c69be427e83bb9981325))
- **web:** stabilize player detail and manual dashboard ([836d963](https://github.com/Jubstaaa/prosbase-v2/commit/836d963e528a22d26595b49799a46fa6b6f2202a))
- **web:** stabilize search and leaderboard rows ([ebe34af](https://github.com/Jubstaaa/prosbase-v2/commit/ebe34af73065ef2c492faf46f543497b916124a3))
- **web:** stabilize team detail hooks ([936132e](https://github.com/Jubstaaa/prosbase-v2/commit/936132e73745c721ce55ea38c90706a9f282bc24))
- **web:** sync sidebar search with query params ([b30faa7](https://github.com/Jubstaaa/prosbase-v2/commit/b30faa75d456159ddb89f1d080f52c150ebcec75))
- **web:** tighten non-player role icon spacing ([bbedbd4](https://github.com/Jubstaaa/prosbase-v2/commit/bbedbd425f290b77aef187af4cac6399e7aeb5ed))
- **web:** use async league filter on teams page ([cf9ddc7](https://github.com/Jubstaaa/prosbase-v2/commit/cf9ddc7e15946b89332115c7014f1bc84ada8096))
- **web:** use correct api method name and argument order for live game ([8582366](https://github.com/Jubstaaa/prosbase-v2/commit/8582366d1d0d17b3a9cd7b0a6b3a6f2679b6c27b))
- **web:** use Docker DNS resolver in nginx to prevent stale API upstream cache ([36636f6](https://github.com/Jubstaaa/prosbase-v2/commit/36636f64ca04e919ab7f011d2297db967e149a2d))
- **web:** use local state for search page ([4635a59](https://github.com/Jubstaaa/prosbase-v2/commit/4635a5961d636f1dc9d2e392b59321cf9c36de63))
- **web:** use overview summary peaks on player page ([a529cb5](https://github.com/Jubstaaa/prosbase-v2/commit/a529cb59594dc5df9e2f34d0e86c5aa45e16fbd4))
- **web:** use probuild filter cards in detail views ([6034623](https://github.com/Jubstaaa/prosbase-v2/commit/6034623364fb949d7bb50188e78f87c644a2b5ff))
- **web:** use stable profile icon urls ([c1211d6](https://github.com/Jubstaaa/prosbase-v2/commit/c1211d6edbbc7f77bbd5d012c1fc9f2fdbb06503))
- **web:** validate live game search before routing ([5111be9](https://github.com/Jubstaaa/prosbase-v2/commit/5111be943732d6ce4947a4ecab28cf38a3251670))
- **worker:** add region to match list insert ([8c0bedc](https://github.com/Jubstaaa/prosbase-v2/commit/8c0bedcd277c9cb17ad59c79f0f2ab5635c24ca9))
- **worker:** align player cargo fields with fandom schema ([7bb04e1](https://github.com/Jubstaaa/prosbase-v2/commit/7bb04e19cc543c9b2b5a2383818965e497550ab3))
- **worker:** await buildPlayerPhotoMap and handle null in decodeHtmlEntities ([a1e362d](https://github.com/Jubstaaa/prosbase-v2/commit/a1e362dae8efbba325742e9e1ca05f38c45b42e8))
- **worker:** clear stale esports sync jobs ([2fdf15e](https://github.com/Jubstaaa/prosbase-v2/commit/2fdf15e74889f7b9238a789a6e55c89f5319baa6))
- **worker:** decode HTML entities in image filenames before MD5 hash and URL generation ([d7c6d0d](https://github.com/Jubstaaa/prosbase-v2/commit/d7c6d0d2252cf90cb2f0559d242a64ac9711fc13))
- **worker:** decode HTML entities in team names and leaguepedia links ([b84a2f9](https://github.com/Jubstaaa/prosbase-v2/commit/b84a2f91bb3d887434d965bdc0a5501762c9d820))
- **worker:** derive player names from cargo id ([fcd3883](https://github.com/Jubstaaa/prosbase-v2/commit/fcd38836ed55dbb89b5a5cec1f2a558f3d02a166))
- **worker:** derive player slugs from roster names ([0a40086](https://github.com/Jubstaaa/prosbase-v2/commit/0a40086b4d06521f0b3e30d29529d2fb00f5332f))
- **worker:** fetch summoner details and limit match collection to pros ([66201bf](https://github.com/Jubstaaa/prosbase-v2/commit/66201bfab0062dcc77781033888e9cc22087e3c4))
- **worker:** filter empty nationality strings before country fallback ([11b35a0](https://github.com/Jubstaaa/prosbase-v2/commit/11b35a0a52f09244aa7ea450bacc71c0360361ee))
- **worker:** improve player image matching ([db54d7d](https://github.com/Jubstaaa/prosbase-v2/commit/db54d7d577865605fa9679893d5f987e3375a10a))
- **worker:** include grandmaster in leaderboard sync ([3726e12](https://github.com/Jubstaaa/prosbase-v2/commit/3726e127cf54157553964dd3c930a1130714ea12))
- **worker:** normalize underscores to spaces in image URL key matching ([10f8d75](https://github.com/Jubstaaa/prosbase-v2/commit/10f8d75b4201af93dff7cecea6c8aa0c9d765ac1))
- **worker:** prefer player names for roster slugs ([5b488df](https://github.com/Jubstaaa/prosbase-v2/commit/5b488df54734f34b8383f0ea3ef1673744b6299d))
- **worker:** preserve unicode player slugs ([2fed38e](https://github.com/Jubstaaa/prosbase-v2/commit/2fed38e2278fcdaf689c3feb0a27a80e8bb13f50))
- **worker:** requeue immediate jobs on restart ([db4ea52](https://github.com/Jubstaaa/prosbase-v2/commit/db4ea52fffb9d9b7b9e1c81b1897977e638407cc))
- **worker:** run esports sync outside bullmq ([f5cd776](https://github.com/Jubstaaa/prosbase-v2/commit/f5cd7765151ffcd1a61242212334912a3326ead3))
- **worker:** sanitize twitch usernames and fix stream status filter ([96a5852](https://github.com/Jubstaaa/prosbase-v2/commit/96a585274019326fab7c71c5933b39caa7844d56))
- **worker:** stabilize esports sync jobs ([918ff97](https://github.com/Jubstaaa/prosbase-v2/commit/918ff974525268a2bd3904a0311bf2171582e6e6))
- **worker:** suffix duplicate team slugs ([6be7c48](https://github.com/Jubstaaa/prosbase-v2/commit/6be7c48d691f6d751ba51e36b41a2bfe7742f48a))
- **worker:** transliterate special chars in slugify, fix decodeHtmlEntities for non-string values ([b007b36](https://github.com/Jubstaaa/prosbase-v2/commit/b007b36b855e468e01198fbf0b2848b8d5573ff3))
- **worker:** unblock summoner refresh retries ([0cbda0c](https://github.com/Jubstaaa/prosbase-v2/commit/0cbda0cdcda9508b0c18347059f999bc1bc095d9))
- **worker:** use Country field instead of Birthplace for wiki API ([c67335c](https://github.com/Jubstaaa/prosbase-v2/commit/c67335c535268a11356775d3598e5a718bb17466))
- **worker:** use fandom page ids for players ([dbce8bd](https://github.com/Jubstaaa/prosbase-v2/commit/dbce8bdfc9b3704ebe9190b296bf70c2df8091ee))
- **worker:** use legacy player id as name fallback ([816af89](https://github.com/Jubstaaa/prosbase-v2/commit/816af891fd3913f09a3c349fe905b49ff2a869a9))

### Performance Improvements

- **sync:** remove resolveImageUrls, use wikiImageUrl MD5 for player photos too ([ff78d7b](https://github.com/Jubstaaa/prosbase-v2/commit/ff78d7b0f9c6615f1c78f09a2d573b61fbc1da3d))
- **sync:** skip team image resolve, use wikiImageUrl MD5 directly ([094f79e](https://github.com/Jubstaaa/prosbase-v2/commit/094f79e3cdfcd585c92778f8ee48dc3f8a3a9372))
- **worker:** speed up summoner refresh throughput ([b42f0c9](https://github.com/Jubstaaa/prosbase-v2/commit/b42f0c9903071780d63116b3503f345c0e7e46ff))

### Reverts

- restore twitch embed iframe on player detail ([01e3a5c](https://github.com/Jubstaaa/prosbase-v2/commit/01e3a5c60a763c0e9bdd3919bb144abd21d1a827))
- **worker:** restore immediate queue scheduling ([c108727](https://github.com/Jubstaaa/prosbase-v2/commit/c108727c650108a2e6245395f1e12fdcffcf8c62))
