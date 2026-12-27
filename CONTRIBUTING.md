# Contributing · Contribuindo · Contribuyendo

🇬🇧 This is an open source project (MIT) and **contributions are very welcome**: bug reports, ideas, translations
(the panel UI is currently in Portuguese), documentation and code.

🇧🇷 Este é um projeto de código aberto (MIT) e **ajudas são muito bem-vindas**: relatos de bugs, ideias, traduções
(a interface do painel está em português), documentação e código.

🇪🇸 Este es un proyecto de código abierto (MIT) y **las contribuciones son muy bienvenidas**: reportes de errores,
ideas, traducciones (la interfaz del panel está en portugués), documentación y código.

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

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
