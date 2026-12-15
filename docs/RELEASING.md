# Publishing GoForge

Start from a clean `develop`. Create a release branch such as `release/0.3.0-beta.1`. The branch suffix uses the full semantic version. Update `goforgeVersion` in `port/product.json` and increment the positive integer `goforgeBuild`. The macOS short version uses the three numeric components. About GoForge displays the full product version. The extension API uses a separate compatibility version.

1. Update the changelog with a heading matching the tag, for example `## v0.3.0-beta.1`. Update the links in both READMEs. Run the tests and packaging instructions in [CONTRIBUTING.md](../CONTRIBUTING.md).
2. Review notices, privacy defaults and the actual files being shipped. Verify the app signature and mount the DMG read-only. Check the Applications link and test a fresh copy of the app on a disposable project. Check that the installer contains no build paths, workspaces or user profiles.
3. Tag the exact commit with an annotated `vMAJOR.MINOR.PATCH`, optionally followed by `-beta.N` or `-rc.N`. Push only the intended branch and tag. GitHub Actions runs checks for branch pushes and builds a macOS artifact for tags or manual runs. Pull requests also run selected native tests.
4. Review the build and smoke results before publishing. Attach the checked DMG and its matching SHA-256 file to a draft GitHub Release. Mark betas and release candidates as pre-releases. Verify both public downloads after publishing. Never replace a released tag or silently swap a binary. Publish corrections under the next version.
5. Keep `main` for stable code. Merge approved release changes back into `develop`. Graduating to a stable version requires an explicit promotion and a new stable tag.

The workflow has read-only repository permissions. Publishing is intentionally separate from CI. The current local beta uses ad hoc signing. Do not describe a release as notarized until it has been signed with Developer ID, submitted to Apple, accepted, stapled and verified after download.
