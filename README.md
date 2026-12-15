<!-- Documentation rewritten by GoForge contributors. -->
<p align="center"><img src="docs/images/header.svg" width="100%" alt="GoForge · An independent IDE for Go on macOS"></p>

<p align="center">
  <a href="https://github.com/ComoffmansCorp/GoForge/releases/download/v0.3.0/GoForge-0.3.0-macos-arm64.dmg"><strong>Download for Apple silicon ↓</strong></a>
  &nbsp; · &nbsp; <a href="https://comoffmanscorp.github.io/ComoffmansCorp/goforge/?lang=en">Interactive tour</a>
  &nbsp; · &nbsp; <a href="https://github.com/ComoffmansCorp/GoForge/releases/tag/v0.3.0">Release notes</a>
  &nbsp; · &nbsp; <a href="ROADMAP.md">Roadmap</a>
  &nbsp; · &nbsp; <a href="README.ru.md">По-русски</a>
</p>

Say a change touches three Go services. **GoForge** shows which files changed in each one, lets you jump to the exact lines, and keeps your terminals running while you switch contexts. It works with edits made in another editor, a generator, or an external coding agent.

[![GoForge showing live edits in three local services](docs/images/live.png)](https://comoffmanscorp.github.io/ComoffmansCorp/goforge/?lang=en)

## Install GoForge

**v0.3.0** &nbsp; · &nbsp; macOS 13+ &nbsp; · &nbsp; Apple silicon &nbsp; · &nbsp; Manual updates

1. Download the [disk image](https://github.com/ComoffmansCorp/GoForge/releases/download/v0.3.0/GoForge-0.3.0-macos-arm64.dmg) and its [SHA-256 file](https://github.com/ComoffmansCorp/GoForge/releases/download/v0.3.0/GoForge-0.3.0-macos-arm64.dmg.sha256). In the download directory, run `shasum -a 256 -c GoForge-0.3.0-macos-arm64.dmg.sha256`.
2. Open the DMG and drag **GoForge** into **Applications**. This build is ad hoc signed and has no Apple notarization. macOS may block the first launch. Review [Apple’s guidance](https://support.apple.com/en-us/102445) before deciding whether to open it.
3. Install [Go](https://go.dev/doc/install) and [gopls](https://go.dev/gopls/) separately. Open a trusted folder with a `go.mod` file. In the integrated terminal, check `go version` and `gopls version`.

## From a symbol to a running service

<table>
<tr><td width="50%"><img src="docs/images/search.png" alt="Search results with a Go source preview"></td><td width="50%"><img src="docs/images/sessions.png" alt="Pinned sessions with switch shortcuts"></td></tr>
<tr><td valign="top"><strong>Search everywhere</strong><br>Tap <kbd>Shift</kbd> twice. Try <code>GetUser</code>, <code>user_test.go:8</code> or <code>? not found</code>. Preview the definition before opening a file.</td><td valign="top"><strong>Pick up where you left off</strong><br>Use <kbd>⌘⌥S</kbd> to switch sessions, then <kbd>⌘L</kbd> to go back. Return to the same caret position or the same live shell.</td></tr>
</table>

| I want to… | Try this |
| --- | --- |
| Test a change while the server keeps running | Save a command in **Run Configurations**. Press <kbd>⌘⌥R</kbd> to run it in a fresh terminal. |
| See what changed in a second repository | Open **Live Changes** with <kbd>⌘⌥L</kbd>, then select **Watch Another Service**. |
| Follow one service as files change | Select **Focus This Service** and press <kbd>⌘⌥⇧L</kbd>. Typing stops automatic navigation. |
| Check a database connection | Open **Database** on the right. Inspect schemas in PostgreSQL, MySQL, SQLite or ClickHouse, or preview Redis key names. |
| Switch projects or find a shortcut | Press <kbd>⌘⌥P</kbd> for projects. The keyboard icon on the right opens a searchable shortcut guide. |

## A workspace that fits your light

<table>
<tr><td><img src="docs/images/editor.png" alt="Dark Graphite"></td><td><img src="docs/images/light.png" alt="GoForge Islands Light"></td><td><img src="docs/images/nord.png" alt="GoForge Nord"></td></tr>
<tr><td align="center">Dark Graphite</td><td align="center">Islands Light</td><td align="center">Nord</td></tr>
</table>

Press <kbd>⌘K</kbd> then <kbd>⌘T</kbd> to preview colors. Use the arrow keys to browse, Enter to keep a theme, or Esc to go back. [Explore the palettes](docs/THEMES.md).

## Scope and limitations

Live Changes compares recent disk snapshots. It cannot infer authorship. The **Agents** tab collects sessions you mark manually. Terminal processes persist while switching in a window, not across a restart. Database tools cover connectivity and metadata. Live MySQL and end-to-end Delve debugging still need verification.

No sign-in is required. Review [privacy and network behavior](PRIVACY.md) before opening private workspaces. When reporting a bug, use a small example and remove private paths and credentials.

[Report a bug](https://github.com/ComoffmansCorp/GoForge/issues/new/choose) · [Contribute](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [License](LICENSE.txt) · [Third-party notices](NOTICE.txt)
