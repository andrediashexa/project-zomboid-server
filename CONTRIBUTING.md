# Contributing · Contribuindo · Contribuyendo

🇬🇧 This is an open source project (MIT) and **contributions are very welcome**: bug reports, ideas, translations
(`panel-rs/static/i18n.json`), documentation and code.

🇧🇷 Este é um projeto de código aberto (MIT) e **ajudas são muito bem-vindas**: relatos de bugs, ideias, traduções
(`panel-rs/static/i18n.json`), documentação e código.

🇪🇸 Este es un proyecto de código abierto (MIT) y **las contribuciones son muy bienvenidas**: reportes de errores,
ideas, traducciones (`panel-rs/static/i18n.json`), documentación y código.

## How to · Como · Cómo

1. **Issues** — open one to report a bug or suggest something. Include the game version, what you did and the logs
   (`docker compose logs pz panel`). **Never paste your `.env` or passwords.**
2. **Pull requests**
   - Fork, create a branch, make your change and open a PR describing what and why.
   - Keep PRs focused: one feature or fix per PR.
   - The panel is Rust (`panel-rs/`, axum + tokio) with a dependency-free HTML/CSS/JS frontend (`panel-rs/static/`).
   - Run the tests: they run automatically in `docker compose build panel` (or `cargo test` inside `panel-rs/`).
   - For UI changes, a screenshot in the PR helps a lot.
3. Write in English, Portuguese or Spanish — whichever you prefer.

## Issue format

Every change to the project is tracked by an issue (epics with sub-issues when the work splits up). Maintainer
issues are written **in English** and follow this structure; reports from users may be in any of the three languages.

- **TL;DR** — one or two sentences: what and why.
- **Conventions** — requirements use the [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) keywords
  (MUST, SHOULD, MAY…).
- **5W2H** table — What, Why, Who, Where, When, How, How much.
- **Requirements** and **Acceptance criteria** (checkboxes).
- A **mermaid** diagram when a flow or architecture is easier to read as a picture.

Commits reference their issue (`Refs #12`) and close it when done (`Closes #12`).

## Versioning and releases

The project follows [Semantic Versioning](https://semver.org/) — `MAJOR.MINOR.PATCH`:

| Bump | When | Example |
|---|---|---|
| MAJOR | A change that needs action from people upgrading: a renamed or removed `.env` variable, a data layout change, a removed feature. | `1.4.2 → 2.0.0` |
| MINOR | New features that keep existing setups working. | `1.4.2 → 1.5.0` |
| PATCH | Bug fixes and documentation. | `1.4.2 → 1.4.3` |

- The current version lives in [`VERSION`](VERSION) and in `panel-rs/Cargo.toml`; the panel shows it in the sidebar.
- Every change goes into the `## [Unreleased]` section of [`CHANGELOG.md`](CHANGELOG.md) (Added / Changed / Fixed /
  Removed), with its issue number.
- Each release is a git tag `vX.Y.Z` plus a GitHub release whose notes are that version's changelog section.

To cut a release:

```bash
# 1. In CHANGELOG.md, rename "## [Unreleased]" items into "## [X.Y.Z] - YYYY-MM-DD" (keep an empty [Unreleased])
#    and add the compare link at the bottom; commit.
scripts/release.sh X.Y.Z          # bumps VERSION + Cargo.toml, commits "Release vX.Y.Z", creates the tag
git push --follow-tags
gh release create vX.Y.Z --title vX.Y.Z --notes-from-tag   # or use the GitHub "Releases" page
```

To upgrade a running server to a release: `git fetch --tags && git checkout vX.Y.Z && docker compose up -d --build`.

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
