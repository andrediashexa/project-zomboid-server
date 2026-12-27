# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html) (`MAJOR.MINOR.PATCH`). See
[CONTRIBUTING.md](CONTRIBUTING.md#versioning-and-releases) for how releases are made.

## [Unreleased]

## [1.2.0] - 2026-12-27

### Added
- `MEM_LIMIT` sets the game container memory cap (default `6g`, previously fixed) and `CPUS` an optional CPU limit
  (default `0`, no limit), both in `.env` (#21).

### Changed
- New visual identity from the brand kit, stored in `assets/branding/`: the web panel uses the logo, icons, favicon,
  web app manifest, the Charcoal / Bone / Olive / Steel / Hazard Orange palette and the Barlow Condensed + Inter fonts;
  the READMEs open with the project banner (#22).

## [1.1.0] - 2026-12-27

### Added
- If the world fails to load (typically an incompatible mod), the server records the reason, stops the hung
  game and lets Docker retry; the panel shows "Failed to start" with the log line and a shortcut to Mods.
  Disabling the bad mod is enough: the next attempt starts normally (#20).

### Changed
- Mods documentation warns that the Workshop "Build 42" tag is set by the author and is not a guarantee (#20).

## [1.0.0] - 2026-12-27

### Changed
- New visual identity for the web panel: flat surfaces with thin rules, a warm dark palette,
  Archivo + Atkinson Hyperlegible typefaces and a hand-drawn line icon set in place of emoji (#16).
- The game server no longer runs SteamCMD `validate` on every start, so a restart takes about a minute
  instead of 3+ minutes. Set `STEAM_VALIDATE=1` to force a full check (#18).
- The panel shows its version in the sidebar and in `/api/status` (#19).

### Fixed
- Restart, scheduled restart and stop from the panel left the server down: the container never exited
  after the game quit, so Docker never started it again (#17).

### Added
- Semantic versioning with `VERSION`, this changelog, git tags, GitHub releases and
  `scripts/release.sh` (#19).

## [0.4.0] - 2026-12-27

### Added
- Steam Workshop mods page: paste a link, ID or collection, see Build 42 compatibility and Mod IDs,
  enable Mod IDs and maps, set the load order. The panel manages `WorkshopItems=`, `Mods=` (B42 format)
  and `Map=`, reads the downloaded `mod.info` files and flags missing IDs and updates
  (#9, #10, #11, #12, #13, #14).
- Optional `STEAM_API_KEY` to search mods by name.

## [0.3.0] - 2026-12-27

### Added
- IPv6 for the panel and the game ports, configured with `BIND_IP6` / `PANEL_BIND6`. The panel runs on an
  IPv6-enabled Docker network so it sees each visitor's real address (#15).

### Notes
- Players still join over IPv4: the Steam build of the game client connects through Steam networking,
  which is IPv4-only.

## [0.2.0] - 2026-12-27

### Added
- The panel in English, Portuguese and Spanish, detected from the browser, with a language picker (#5, #6, #7).
- `GAME_LANG` for the in-game restart warnings (#8).

## [0.1.1] - 2026-12-26

### Added
- MIT license, contribution guide and project badges (#4).

## [0.1.0] - 2026-12-26

### Added
- Project Zomboid Build 42 dedicated server in Docker, installed and updated by SteamCMD.
- Rust web panel: dashboard, players, live console, every server and sandbox option, spawn towns,
  scheduled restarts, configuration history and raw file editor.
- World backup restore, safety snapshots and "start a new world" (#2).
- Default login admin / admin with a mandatory change on first access (#3).

[Unreleased]: https://github.com/andrediashexa/project-zomboid-server/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/andrediashexa/project-zomboid-server/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/andrediashexa/project-zomboid-server/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/andrediashexa/project-zomboid-server/compare/v0.4.0...v1.0.0
[0.4.0]: https://github.com/andrediashexa/project-zomboid-server/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/andrediashexa/project-zomboid-server/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/andrediashexa/project-zomboid-server/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/andrediashexa/project-zomboid-server/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/andrediashexa/project-zomboid-server/releases/tag/v0.1.0
