# Changelog

## v0.4.0

AllForge brings the editor and an agent workspace into one macOS application.

- Switch between Code and Agents. Run an interactive CLI, connect tasks, use separate Git worktrees and review lines beside a terminal.
- Detect 26 language profiles, pin a folder profile and choose how to install missing tools from Open VSX.
- Use the bundled Russian language pack, new app icon and language-aware title and accents.
- Keep the existing profile, settings keys and bundle identifier when upgrading from 0.3.0.

The macOS arm64 image is ad hoc signed. Updates are manual. External agent CLIs, SDKs and credentials are separate. Check the [privacy notes](PRIVACY.md) before running a chain.

## v0.3.0

First stable release for macOS on Apple silicon, published December 15, 2026.

- Search files, Go types and symbols, text, actions and saved commands with a live source preview.
- Switch between project folders, service editors and live terminals. Pin sessions and restore the cursor when returning.
- Follow external edits across Go modules and compare recent disk snapshots.
- Save run configurations and start independent terminals with a project-relative working directory.
- Test data sources including Redis and ClickHouse. Preview metadata without storing passwords.
- Switch between dark and light palettes and browse effective keyboard shortcuts.
- Install from a versioned DMG with a SHA-256 checksum. Updates are manual.

Known limits include ad hoc signing without notarization, manual agent session grouping, and incomplete validation of Delve and MySQL.

## v0.3.0-beta.1

Initial pre-release for installation and workflow testing. Superseded by v0.3.0.
