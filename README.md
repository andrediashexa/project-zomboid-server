<p align="center">
  <img src="assets/branding/banners/pzs-readme-1600x500.png" alt="Project Zomboid Server — Docker dedicated server" width="100%">
</p>

# Project Zomboid dedicated server in Docker + Rust web panel

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![Contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

🌐 **English** · [Português](README.pt-BR.md) · [Español](README.es.md)

A **Project Zomboid (Build 42)** dedicated server in Docker, with a lightweight **web admin panel** written in Rust.
The panel exposes **every game option** through a UI designed for people who don't want to hand-edit `.ini` and `.lua`
files.

---

## Features

**Server**
- Installs and updates the game on every start via SteamCMD (`public` branch, Build 42 stable).
- Clean shutdown: the world is saved before every stop (`docker stop`, restart, panel).
- Remote console (RCON) reachable only inside the Docker network; the port is not published.
- Initial setup via `.env` (name, password, player slots, memory, admin account).

**Web panel**
- **Dashboard**: server state (online / starting with the current phase / stopped), start, stop or restart with in-game
  warnings and a cancellable countdown, save the world, broadcast messages, connection details with copy buttons.
- **Players**: who is online and every account (read from the game database), access level, kick, ban/unban,
  teleport, god mode, invisibility and account creation.
- **Console**: live log with filters, admin commands with history and a list of useful commands.
- **Server / World rules**: **all** options from the `.ini` (~145) and sandbox (~269), read from the comments in the game's
  own files (type, min/max, default, choices), so options added in future versions show up automatically. Categories,
  search, “only non-default” filter, reset to default, before/after review, server-side validation, concurrent-edit
  detection and an automatic backup on every save.
- **Spawn**: which towns players can spawn in.
- **Mods**: Steam Workshop mods installed by pasting a link, an ID or a whole collection (see below).
- **Schedules**: daily restarts with advance warning.
- **Backups**: world restore (world, accounts and/or configuration) from the game's automatic backups or manual
  copies; automatic safety copy before restoring; “start a new world” (archives the current one); configuration history
  with restore.
- **Files**: raw config file editor for advanced use.
- Mobile-friendly, in **English, Portuguese and Spanish**: the language is detected from the browser/OS and can be changed in the menu.

**Panel security**
- Default login `admin` / `admin` with a **mandatory password change on first access**. Keeping the default password is
  possible only after explicitly acknowledging the risk, and the panel then shows a permanent warning.
- Passwords hashed with **argon2**; `HttpOnly` + `SameSite=Strict` session cookie; CSRF protection; lockout after 5
  failed logins.
- The panel has **no** access to the Docker socket: it starts and stops the game through a control file (see below).

---

## Requirements

- Linux with Docker and the Docker Compose plugin.
- ~4 GB of free RAM for the game (configurable) and ~10 GB of disk.
- **UDP ports 16261 and 16262** open to players.

## Quick start

```bash
git clone https://github.com/andrediashexa/project-zomboid-server.git
cd project-zomboid-server
cp .env.example .env
# edit .env: SERVER_NAME, SERVER_PASSWORD, ADMIN_PASSWORD, and generate RCON_PASSWORD:
sed -i "s/^RCON_PASSWORD=.*/RCON_PASSWORD=$(openssl rand -hex 16)/" .env
chmod 600 .env
docker compose up -d --build
```

The first start downloads the game (~3 GB) and generates the world, which takes a few minutes. Follow it with
`docker compose logs -f pz`.

Open the panel at `http://<PANEL_BIND>:8090` (only `127.0.0.1` by default), log in with **admin / admin** and choose a
new password.

In the game: **Join → Add server**, enter the server IP, port `16261` and the server password. The player account
(username/password) is created on first join.

## Configuration (`.env`)

| Variable | Description |
|---|---|
| `SERVER_NAME` | Internal name of the world and config files (no spaces). |
| `PUBLIC_NAME` | Name shown in the server browser.¹ |
| `SERVER_PASSWORD` | Password to join the server.¹ |
| `MAX_PLAYERS` | Maximum players.¹ |
| `MAX_RAM` | JVM memory (e.g. `4g`). |
| `MEM_LIMIT` | Memory cap of the game container (default `6g`). Keep it about 3-4 GB above `MAX_RAM`. |
| `CPUS` | CPU cores the game may use (default `0` = no limit). `MAX_RAM`, `MEM_LIMIT` and `CPUS` apply after `docker compose up -d pz`. |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | In-game admin account created on first start. |
| `RCON_PASSWORD` | Remote console password (used internally by the panel). |
| `PANEL_TZ` | Time zone for schedules (e.g. `America/Sao_Paulo`). |
| `STEAM_API_KEY` | Optional. Enables searching mods by name in the panel ([get a key](https://steamcommunity.com/dev/apikey)). Pasting links works without it. |
| `DAILY_RESTART` | Initial daily restart time(s), e.g. `05:00` (empty = off). Editable in the panel. |
| `STEAM_VALIDATE` | `1` makes SteamCMD check every game file on each start (slow, minutes). Off by default: updates are still downloaded; the full check only runs on the first install. |
| `GAME_LANG` | Language of the restart warnings sent to the in-game chat: `en`, `pt` or `es`. |
| `BIND_IP` | IP the game listens on (default `0.0.0.0`). |
| `PANEL_BIND` | IP the panel listens on (default `127.0.0.1`). |
| `BIND_IP6` | IPv6 the game listens on (default `::`, all addresses). |
| `PANEL_BIND6` | IPv6 the panel listens on (default `::1`, local only). |
| `PANEL_USER` / `PANEL_PASSWORD` | Optional initial panel login instead of `admin` / `admin`. |

¹ Applied only on first start; after that, change them in the panel (the `.ini` becomes the source of truth).

**IPv6** works out of the box for both the game and the panel: set `BIND_IP6` / `PANEL_BIND6` to the server's IPv6
address (the panel opens at `http://[address]:8090`). **Players must join over IPv4**: the Steam build of the game
client joins through Steam networking, which is IPv4-only. The game ports are still published on IPv6, ready for the day the client supports it. The panel runs on its own
IPv6-enabled Docker network so it sees each visitor's real address (login lockout is per person). If the host has
IPv6 disabled, remove the `[…]` port lines from `docker-compose.yml`.

## Operations

| Action | Command |
|---|---|
| Logs | `docker compose logs -f pz` |
| Restart (saves first, updates the game on boot) | `docker compose restart pz` |
| Stop / start everything | `docker compose down` / `docker compose up -d` |
| Admin console command | `docker compose exec pz pzcmd servermsg "Hello"` |
| Other commands | `players`, `save`, `kick "name"`, `setaccesslevel "name" admin`, `adduser "name" "password"` |

**Restarting from the panel** warns players, saves the world and quits the game; the `pz` container then exits
and Docker (`restart: unless-stopped`) starts it again. A restart takes about a minute (longer when the game updates).

**Stopping from the panel** creates `data/zomboid/.panel/hold`. While it exists, the `pz` container stays up but the game
does not start, even after a host reboot. To start without the panel: `rm data/zomboid/.panel/hold`.

**Forgot the panel password?** Delete `data/zomboid/.panel/auth.json` and restart the panel
(`docker compose restart panel`). The login goes back to `admin` / `admin` (or `PANEL_USER` / `PANEL_PASSWORD`).

## Steam Workshop mods

1. Find the mod on the [Project Zomboid Workshop](https://steamcommunity.com/app/108600/workshop/) and copy the page
   link (a collection link adds every mod in it).
2. In **Mods**, paste it and click **Add**. The panel shows the title, picture, size, whether the author marked it as
   **Build 42** compatible, and the **Mod IDs** found in the description. Untick the ones you don't want.
3. **Save** and restart the server. The game downloads the files from Steam at startup; players download them
   automatically when they join.
4. After the download the panel reads each mod's `mod.info` and shows its real Mod IDs, warns when an enabled Mod ID does
   not exist in the files, and flags updates published on the Workshop.

The panel writes `WorkshopItems=`, `Mods=` (Build 42 format, each ID prefixed with `\`) and `Map=` (mod maps before
the base map) to the server `.ini`, with an automatic backup. Use **Load order** to put frameworks and libraries first.
Only use mods marked for Build 42: Build 41 mods usually break the world. The "Build 42" tag is set by each author
and is not a guarantee: if a mod stops the world from loading, the panel shows **Failed to start** with the error line.
Disable the last mod you added and the server retries on its own; it keeps retrying about once a minute until then.

## Backups and restore

- The game makes a backup on every start (keeps the last 5) and on version changes, in `data/zomboid/backups/`.
- In **Backups**, with the server stopped, pick a backup and what to restore: **world** (map, buildings and
  characters), **accounts** (users, access levels and bans) and/or **configuration**.
- Before any restore the panel saves a full copy of the current state in `data/zomboid/old-worlds/`. It appears in the
  list and can be restored too.
- **Start a new world** archives the current world in `old-worlds/` and keeps accounts and settings.
- For off-site backups, copy the `data/zomboid/` folder.

## Layout

```
build/                Server image (Debian + SteamCMD) and entrypoint
panel-rs/             Web panel (Rust: axum + tokio; HTML/CSS/JS frontend embedded in the binary)
  src/main.rs         HTTP routes, auth, status, schedules
  src/opts.rs         Parsing/validation/saving of every .ini and sandbox option
  src/world.rs        World backups, restore, new world
  src/workshop.rs     Steam Workshop lookup, mod.info scan, Mods/Map config
  src/auth.rs         Credentials (argon2) and first-access flow
  src/rcon.rs         RCON client
  static/             UI
docker-compose.yml
.env.example
scripts/release.sh    Cuts a release (VERSION, Cargo.toml, tag)
CHANGELOG.md          What changed in each version
VERSION               Current version
data/                 (created at runtime, not versioned) game install, world, configs, backups
```

The panel's tests run during the image build (`cargo test`).

## Versions and upgrades

Releases follow [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`) and are published as
[GitHub releases](https://github.com/andrediashexa/project-zomboid-server/releases); what changed in each one is in
[CHANGELOG.md](CHANGELOG.md). The panel shows its version in the sidebar.

To upgrade (the world and settings in `data/` are kept):

```bash
git fetch --tags
git checkout vX.Y.Z            # the release you want
docker compose up -d --build
```

A MAJOR version bump means the changelog lists something you need to do (for example a renamed `.env` variable).

## Contributing

This is an **open source** project and **contributions are welcome**: bug reports, ideas, translations (new languages go
in `panel-rs/static/i18n.json`), documentation and code. See [CONTRIBUTING.md](CONTRIBUTING.md) and feel free to open an issue
or a pull request.

## Visual identity

The logo, icons, banners, colours and brand guide live in [`assets/branding/`](assets/branding/README.md). The web panel uses them too (favicon, logo, palette and fonts).

## License

[MIT](LICENSE): free to use, modify and redistribute.

## Security

- **Do not expose the panel to the internet** without a reverse proxy with HTTPS (or a VPN). By default it listens on
  `127.0.0.1` only.
- Change the default `admin` / `admin` password on first access.
- `.env` holds passwords: keep it `chmod 600` and out of version control (it is already in `.gitignore`).

---

Project Zomboid is a trademark of The Indie Stone. This project is not affiliated with The Indie Stone.
