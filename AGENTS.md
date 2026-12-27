<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Releases

Every release has a `MAJOR.MINOR.PATCH` version.

- **Major:** a change that people or the host must act on, such as removed features, renamed settings, or data that can't go back to the previous version. `1.0.0` is for when the owner calls the app stable.
- **Minor:** a new capability. Patch goes back to 0.
- **Patch:** fixes and small improvements to what's already there.

Before `1.0.0`, a breaking change bumps minor, and its changelog entry starts with **Breaking**.

For each release, in one commit:

1. Run `npm version <major|minor|patch> --no-git-tag-version`, which updates `package.json` and `package-lock.json`.
2. Add a dated entry at the top of `CHANGELOG.md`, written for people who use the app.

Then tag that commit `vX.Y.Z` with an annotated tag. Never reuse or lower a version that has shipped.
