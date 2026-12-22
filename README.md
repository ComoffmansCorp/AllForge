<p align="center"><img src="docs/images/header.svg" width="100%" alt="AllForge · Code and agents on macOS"></p>

<p align="center">
  <a href="https://github.com/ComoffmansCorp/AllForge/releases/download/v0.4.0/AllForge-0.4.0-macos-arm64.dmg"><strong>Download AllForge 0.4.0 ↓</strong></a>
  &nbsp; · &nbsp; <a href="https://comoffmans.is-a.dev/ComoffmansCorp/allforge/?lang=en">Interactive tour</a>
  &nbsp; · &nbsp; <a href="README.ru.md"><strong>По-русски</strong></a>
  &nbsp; · &nbsp; <a href="https://github.com/ComoffmansCorp/AllForge/releases/tag/v0.4.0">Release notes</a>
  &nbsp; · &nbsp; <a href="https://github.com/ComoffmansCorp/AllForge/issues/new/choose">Feedback</a>
</p>

**AllForge** is a native Rust IDE for Apple silicon. Edit a service, start a terminal agent and review its changes in the same window. The interface defaults to Russian.

[![AllForge editing a Python project with the project tree open](docs/images/allforge-editor.png)](https://comoffmans.is-a.dev/ComoffmansCorp/allforge/?lang=en)

## From code to a reviewed change

Press **⌘⌥2** to open **Агенты**. Pick a project on the left. Start your preferred CLI in **Терминал** or create a task. Each task gets a tab. Keep the diff and shell side by side while you work.

![Agents workspace with task tabs, an inline diff, terminal and changed files](docs/images/allforge-agents.png)

- **Plan a sequence.** Connect tasks or create a plan → implementation → review chain. The next task receives the completed result. The queue runs up to four folders concurrently, one scheduled task per folder.
- **Keep experiments separate.** Create a Git worktree from the last commit with **＋** next to **Проекты**. Uncommitted edits stay in the original folder. Review and merge your branch yourself.
- **Review a line.** Select a changed file, click a line and save a note with **⌘↵**. Collect notes into a follow-up task. Press **⌘⌥1** to return to the editor.

<details>
<summary>See a line comment in the review pane</summary>

![AllForge review with a note on a changed line](docs/images/allforge-review.png)

</details>

The screenshots use a sample project and illustrative task output. Automated tasks require a separately installed and authenticated Codex, Claude, Gemini or OpenCode CLI. Review the confirmation before starting. Tools can modify files and send project data to their provider. See [Privacy](PRIVACY.md).

## One editor across projects

| Action | Shortcut or setting |
| --- | --- |
| Find files, symbols, text, actions and saved commands with a preview | Double Shift or **⌘⌥J** |
| Switch projects or return to an open session | **⌘⌥P** or **⌘⌥S** |
| Run a saved command in a fresh terminal | **⌘⌥R** |
| Follow external edits across services | **⌘⌥L** |
| Check PostgreSQL, MySQL, SQLite, Redis or ClickHouse connections | **Источники данных и драйверы** |
| Choose a color theme | **⌘K**, then **⌘T** |

AllForge recognizes [26 language profiles](port/extensions/goforge-languages/profiles.js) from filenames and project markers. In mixed repositories the active file helps select the right profile. Use **Выбрать язык проекта** to pin a language. The extension setting `allforge.languages.extensions` accepts `ask` (default), `automatic` and `off`. Suggested extensions come from Open VSX in trusted local folders. Toolchains and support for debugging vary by language.

## Install on macOS 13 or later

1. Download the [Apple silicon DMG](https://github.com/ComoffmansCorp/AllForge/releases/download/v0.4.0/AllForge-0.4.0-macos-arm64.dmg) and [SHA-256 file](https://github.com/ComoffmansCorp/AllForge/releases/download/v0.4.0/AllForge-0.4.0-macos-arm64.dmg.sha256). In the download folder run `shasum -a 256 -c AllForge-0.4.0-macos-arm64.dmg.sha256`.
2. Open the image and drag **AllForge** into **Applications**. This build has an ad hoc signature and no Apple notarization. macOS may block the first launch. Read [Apple’s guidance](https://support.apple.com/en-us/102445) before opening it.
3. Open a project folder. Install the SDK and tools you need. For Go, check `go version` and `gopls version` in the terminal.

**Upgrading from 0.3.0?** Quit the previous app first. The bundle identifier, existing profile and settings keys are retained. The app name has changed, so the two app bundles may appear side by side. Updates are manual.

[Build locally](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [License](LICENSE.txt) · [Notices](NOTICE.txt)
