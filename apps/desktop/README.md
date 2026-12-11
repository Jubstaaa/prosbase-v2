# PROSBASE Stream Manager

Automatically spectate pro League of Legends games on your stream. Twitch chat votes which game to watch.

## How It Works

1. App scans for active pro games (Challenger/Grandmaster players with teams)
2. If 2+ games are found, a 45s Twitch chat poll starts (up to 4 games; ties are broken at random). A single game is spectated without a poll.
3. Viewers vote with `!vote1`, `!vote2`, etc.
4. Winner's game opens in LoL spectator mode
5. When game ends, cycle repeats with new games
6. OBS overlay shows live game data + poll UI

## Setup

### 1. Download

The repository is private, so the first install comes from the GitHub release (draft or published) by someone with repo access; after that the app updates itself (see [Releases and signing](#releases-and-signing)). Download:

- **Windows**: `.exe` installer or `.msi`

### 2. Get Twitch Credentials

**OAuth Token:**

1. Go to [twitchtokengenerator.com](https://twitchtokengenerator.com)
2. Select these scopes:
    - `chat:read`
    - `chat:edit`
    - `channel:manage:broadcast` (for auto title update)
3. Generate token, copy the **Access Token**

**Client ID:**

- Use the Client ID shown on twitchtokengenerator.com after generating
- Or create your own app at [dev.twitch.tv/console](https://dev.twitch.tv/console)

### 3. Configure the App

1. Open PROSBASE Stream Manager
2. Login with admin password
3. Go to **Settings**
4. Fill in:
    - **Channel**: Your Twitch channel name
    - **OAuth Token**: `oauth:your_token_here`
    - **Client ID**: Your Twitch Client ID
5. Save

**Where settings are stored:** the channel and Client ID go to `config.json` in the app data
folder (`%APPDATA%\com.prosbase.stream-manager\` on Windows). The admin login token and the Twitch
OAuth token go to the operating system's credential store instead: Windows Credential Manager
(Control Panel → Credential Manager → Windows Credentials → Generic Credentials:
`auth_token.com.prosbase.stream-manager` and `twitch_oauth.com.prosbase.stream-manager`), or the
login Keychain on macOS (service `com.prosbase.stream-manager`). The admin token never reaches the
app's web view: the Rust side keeps it and adds it to the API calls itself. A version that kept the tokens in
`config.json` has them moved over on first start; if the credential store refuses that move, the old
copy stays where it was and the log says so. A token is never written to `config.json` any more:
when the credential store refuses to save one, saving (or logging in) fails with the reason shown in
the app. `config.json` is replaced atomically and is readable by the owner only on macOS.

### 4. OBS Overlay

Add a **Browser Source** in OBS with this URL:

```
https://prosbase.com/stream-overlay?key=YOUR_OVERLAY_KEY
```

**Settings:**

- Width: `1920`
- Height: `1080`
- Custom CSS: leave empty
- Check "Shutdown source when not visible"

The overlay shows:

- **Poll mode**: Match options with player cards, vote counts
- **Live mode**: Blue/Red team player cards with champion, rank, LP around the minimap area

### 5. League of Legends Settings

For the overlay to align correctly with the game HUD and minimap:

| Setting           | Value |
| ----------------- | ----- |
| **HUD Scale**     | `75`  |
| **Minimap Scale** | `6`   |

Go to: Settings → Interface → adjust HUD Scale and Minimap Scale.

The app finds the game through the install location the Riot Client registers in Windows
(`InstallLocation` of `Riot Game league_of_legends.live` under the Uninstall registry key), then the
default `Riot Games\League of Legends` folders on `C:` and `D:`; on macOS it expects
`/Applications/League of Legends.app`. If none holds the game, spectating fails with the list of places
it looked in.

### 6. Start Streaming

1. Open the app, click **Start**
2. App connects to Twitch, scans for games
3. Poll starts in chat, viewers vote
4. LoL spectator opens automatically
5. When game ends, new poll starts

## Chat Commands

| Command  | Description      |
| -------- | ---------------- |
| `!vote1` | Vote for match 1 |
| `!vote2` | Vote for match 2 |
| `!voteN` | Vote for match N |

No spaces between `!vote` and the number.

## Auto Title Update

When a game starts, the channel title updates to:

```
SoloQ: Player1, Player2, Player3
```

Requires `channel:manage:broadcast` scope in your OAuth token.

## Chat Messages

When poll ends:

```
Winner !: Match 1
Watch The Legends: https://prosbase.com/player/faker, https://prosbase.com/player/caps
```

## Development

> [!WARNING]
> The app always talks to the production API, in dev mode too: the host is the `API_URL` constant in
> `src-tauri/src/api.rs`. Dev mode logs in with the production admin password, and starting a
> session overwrites the live overlay state on prosbase.com. To test against a local API, change
> `API_URL` temporarily and do not commit it.

Needs Rust stable (`rustup`) in addition to the [repository prerequisites](../../README.md#prerequisites).
The Tauri CLI is the npm package `@tauri-apps/cli` in this workspace, installed by `bun install`;
nothing is installed with cargo.

```bash
# From the repository root
bun install
bun run dev:desktop          # Vite on http://localhost:3003 plus the Tauri window

# From apps/desktop
bun run tauri build          # installers, the same command CI runs
bun run test                 # React hooks and lib tests (vitest, happy-dom)

# From apps/desktop/src-tauri, what CI runs on Windows (needs ../dist: run `bun run build` first)
cargo fmt --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked
```

The front end parses every command result with the zod schemas in `src/tauri/commands.ts`, and
`src/tauri/contract.test.ts` and `src-tauri/src/contract_tests.rs` meet in `src/tauri/fixtures/`: Rust
writes the results there and reads the arguments back, the front end writes the arguments and parses
the results. After changing a command's types on purpose, rerun the side you changed with
`UPDATE_CONTRACT_FIXTURES=1` (`bun run test` or `cargo test`), then the other side's tests.

| Path                        | What                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/`                      | React UI: `app.tsx`, `features/` (`login`, `settings`, `stream-manager`, `updater`), `tauri/` (commands)   |
| `src-tauri/src/`            | Rust commands, one module per feature: `api.rs`, `config.rs`, `scoreboard.rs`, `spectator.rs`, `twitch.rs` |
| `src/tauri/fixtures/`       | JSON examples of every command's result and argument types, checked by both the Rust and the TS tests      |
| `src-tauri/tauri.conf.json` | App id, version, bundle targets (NSIS, MSI), updater endpoint and public key                               |
| `scripts/bump-version.ts`   | release-it's `before:bump` hook: writes the version to `tauri.conf.json`, `Cargo.toml` and `Cargo.lock`    |
| `CHANGELOG.md`              | Generated at release time from conventional commits that touch `apps/desktop`                              |

The app reads no environment variables of its own; Tauri sets `TAURI_ENV_DEBUG` for dev builds.

### Releases and signing

Only the desktop app is versioned. A release takes a pull request and a tag:

1. On a branch from an up-to-date `main`, run `bun run release:desktop`. release-it picks the next version from the conventional commits; its `before:bump` hook (`apps/desktop/scripts/bump-version.ts`) writes it to `apps/desktop/src-tauri/tauri.conf.json`, `Cargo.toml` and `Cargo.lock`, release-it writes `apps/desktop/package.json`, and the `after:bump` hook refreshes the root `bun.lock`. It then updates `apps/desktop/CHANGELOG.md` and commits `chore: release desktop vX.Y.Z`.
2. Open a pull request with that commit and squash-merge it once CI passes.
3. Tag the merge commit on `main` and push the tag: `git tag desktop-vX.Y.Z <sha> && git push origin desktop-vX.Y.Z`.
4. `.github/workflows/desktop-release.yml` runs the checks, verifies that the tag is on `main` and matches `tauri.conf.json`, builds the NSIS and MSI installers on Windows, signs them for the updater, uploads them privately to the `prosbase-desktop-updates` bucket and creates a **draft** GitHub release.
5. Install the draft's installer once on a Windows machine and check login, a scan and the overlay.
6. Publish the draft. `.github/workflows/desktop-publish.yml` makes that version's files public and points `desktop/latest.json` at it, so installed apps offer the update.

If the build is bad, do not publish the draft: delete it and the tag, fix, and release a new version. A version number is never reused, because the workflow refuses to overwrite a version already in the bucket.

**Updater signing key.** The updater refuses an update whose signature does not match the public key compiled into the installed app (`plugins.updater.pubkey` in `tauri.conf.json`). The private key and its password are the secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` of the `desktop-release` environment, which only `desktop-v*` tags can deploy to; never repository-level, where any branch's workflow could read them. Keep an offline copy in the password manager. If the private key is lost, installed apps can never update again and every user has to install a build with a new public key by hand. Never rotate the key without first shipping the new public key in a release signed with the old one. `DESKTOP_SPACES_KEY` and `DESKTOP_SPACES_SECRET`, in the same environment, upload the artifacts to the bucket. This signature is not Windows code signing: the installers have no Authenticode signature, so SmartScreen warns on first install ("More info", then "Run anyway"). Each release ships `SHA256SUMS.txt` to verify the download.

## Requirements

- League of Legends installed
- **Vanguard must be completely closed** before launching the app (right-click Vanguard tray icon → Exit). LoL spectator mode will not work while Vanguard is running.
- Windows 10+ (the only platform that is built and released; macOS works for development only)
- Twitch account with OAuth token
