# Privacy in AllForge

AllForge does not require an account or a company network. The macOS build has no AllForge analytics backend. Editor telemetry, experiments and background extension updates default to off. Manual releases use GitHub. These settings do not govern every third-party tool.

## What stays on your Mac

- The application uses its own profile, normally `~/.goforge`. Recent folders, settings, run configurations and database connection details can identify a project. Avoid putting credentials in commands, names or URLs.
- Live Changes watches trusted local projects and any additional folders you select. Recent text snapshots are kept in memory for comparison. File changes cannot identify the person or tool that made them. Disable it in Settings with `goforge.live.enabled`.
- The Agents workspace saves task descriptions, dependencies, selected models, results and line notes in local workspace state. Notes can include source text. The built-in terminal keeps its scrollback in memory. Saved tasks remain on disk until removed. Do not include secrets.
- Isolated tasks create a Git branch and a linked worktree in local extension storage. Removing a task leaves its files and branch intact. Review your changes before cleaning up worktrees with Git.
- Database profiles omit passwords from saved connection settings. Test Connection contacts the selected destination and sends the credentials needed for that connection. Select TLS when available. Redis key previews are optional.
- The terminal runs your shell. Shell history, crash reports, editor backups and tool caches follow their own settings.

## When a network connection can occur

Automated tasks run a locally installed CLI after confirmation. The tool may modify files and send prompts, selected code, earlier task results and other project data to its provider under its own settings. Dependent tasks can run in another project and receive earlier results. Check the folders and providers before approving the queue. Manual terminal mode leaves command entry and copying the task to you.

Language detection reads local names and manifests. The default `ask` mode prompts before installing recommended extensions in trusted local projects. A user can enable `automatic` installation or disable suggestions with `off` in `allforge.languages.extensions`. Searching or installing extensions can contact [Open VSX](https://open-vsx.org/). Git operations use configured remotes. Extensions run code and may have their own network and data policies. Review their publishers and permissions before installing or opening a trusted workspace. Go commands, gopls and the Go extension can query module proxies, checksum services or tool downloads according to your environment. Check [Go module privacy](https://go.dev/ref/mod#private-modules) and [Go telemetry settings](https://go.dev/doc/telemetry) when working on private code.

## Sharing feedback

Public reports can be indexed. Reproduce issues on a small example and remove project names, paths, credentials, internal links and unrelated logs. Report security issues through [the private channel](SECURITY.md).
