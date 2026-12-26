## NoticeLens Git workflow

The owner has authorized publishing each completed NoticeLens update unless they give different instructions for that update. Verify the changes, commit only the files for the task, push to the existing GitHub repository (Elyab1221/NoticeLens), and release the same revision to the existing Vercel production project (elyab1221/noticelens). Check whether a deployment for the revision is already running before starting another. Verify the GitHub revision and the live site at https://noticelens-psi.vercel.app before reporting success. Keep credentials, unrelated edits and generated files out of releases. Preserve the Git configuration and remotes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
