# Privacy in GoForge

GoForge does not require an account or a company network. The macOS build has no GoForge analytics backend. Editor telemetry, experiments and background extension updates default to off. Manual releases use GitHub. These settings do not govern every third-party tool.

## What stays on your Mac

- The application uses its own profile, normally `~/.goforge`. Recent folders, settings, run configurations and database connection details can identify a project. Avoid putting credentials in commands, names or URLs.
- Live Changes watches trusted local projects and any additional folders you select. Recent text snapshots are kept in memory for comparison. File changes cannot identify the person or tool that made them. Disable it in Settings with `goforge.live.enabled`.
- Agents is a list of sessions you mark. GoForge does not import conversations or send project code to an AI service.
- Database profiles omit passwords from saved connection settings. Test Connection contacts the selected destination and sends the credentials needed for that connection. Select TLS when available. Redis key previews are optional.
- The terminal runs your shell. Shell history, crash reports, editor backups and tool caches follow their own settings.

## When a network connection can occur

Searching or installing extensions can contact [Open VSX](https://open-vsx.org/). Git operations use configured remotes. Extensions run code and may have their own network and data policies. Review their publishers and permissions before installing or opening a trusted workspace. Go commands, gopls and the Go extension can query module proxies, checksum services or tool downloads according to your environment. Check [Go module privacy](https://go.dev/ref/mod#private-modules) and [Go telemetry settings](https://go.dev/doc/telemetry) when working on private code.

## Sharing feedback

Public reports can be indexed. Reproduce issues on a small example and remove project names, paths, credentials, internal links and unrelated logs. Report security issues through [the private channel](SECURITY.md).
