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

Go to [Releases](https://github.com/Jubstaaa/prosbase-v2/releases) and download:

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
login Keychain on macOS (service `com.prosbase.stream-manager`). A version that kept the tokens in
`config.json` has them moved over on first start. If the credential store refuses a token, the app
keeps it in `config.json` so it still works, and says so in the log; it tries to move it again on the
next start.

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

```bash
# Install dependencies
bun install

# Run desktop app (dev mode)
bun run dev:desktop

# Build for production (from apps/desktop; the same command CI runs)
bun run tauri build

# Release new version
bun run release:desktop
```

The API host is hardcoded to `https://prosbase.com` (`src-tauri/src/lib.rs`), in dev mode too.
Dev mode logs in with the production admin password, and starting a session overwrites the live
overlay state. To test against a local API, change `API_URL` temporarily.

Releases: `release:desktop` only works from `main`. Pushing the `desktop-v*` tag starts
`.github/workflows/desktop-release.yml`, which runs the checks, verifies the tag matches
`tauri.conf.json`, and creates a **draft** GitHub release. Publish the draft after installing the
build once. The installers are not code-signed, so Windows SmartScreen warns on first run.

## Requirements

- League of Legends installed
- **Vanguard must be completely closed** before launching the app (right-click Vanguard tray icon → Exit). LoL spectator mode will not work while Vanguard is running.
- Windows 10+ (the only platform that is built and released; macOS works for development only)
- Twitch account with OAuth token
