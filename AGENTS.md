# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

- `assets/startos-wavelog.php` replaces upstream's web installer, which must never run: it is
  open to the first visitor and asks for the database password. Keep it in step with upstream's
  `install/` on every bump (see `UPDATING.md`); never re-enable the installer instead.
- Never edit Wavelog's `config.php` from TypeScript. Package-owned settings reach it only as
  `WAVELOG_*` environment variables read by the StartOS block the helper appends.
- `storeJson.merge` unions arrays instead of replacing them, which is why the callbook choice
  is derived from which logins are set rather than stored as a list. Don't add arrays to
  `store.json` that need shrinking.
- Test the helper against the real image before packing: run MariaDB and the Wavelog image
  in Docker and call `php startos-wavelog.php install|reset|hash` with the `WL_*` variables
  from `startos/utils.ts`. Use `--entrypoint php`: the image's entrypoint needs root.
