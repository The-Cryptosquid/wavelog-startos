<p align="center">
  <img src="icon.png" alt="Wavelog Logo" width="21%" />
</p>

# Wavelog on StartOS

> Everything not listed in this document should behave the same as upstream
> Wavelog. If a feature, setting, or behavior is not mentioned here, the upstream
> documentation is accurate and fully applicable — see the Documentation section
> of `instructions.md` for links.

[Wavelog](https://github.com/wavelog/wavelog) is a self-hosted, web-based logbook
for radio amateurs: it logs contacts from the browser or from logging and rig
control software through its API, syncs with LoTW, QRZ.com, eQSL, Club Log and
HRDLog, and tracks awards. This package runs upstream's own image with a MariaDB
database beside it, and sets Wavelog up from a StartOS action instead of its web
installer.

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Package Signing](#package-signing)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

Two upstream images run unmodified. One package script,
`assets/startos-wavelog.php`, is mounted read-only into the Wavelog image at
`/usr/local/share/startos/startos-wavelog.php`.

| Item          | Wavelog                                                    | MariaDB                                     |
| ------------- | ---------------------------------------------------------- | ------------------------------------------- |
| Image         | `ghcr.io/wavelog/wavelog` (upstream)                       | `mariadb` (official)                        |
| Architectures | x86_64, aarch64                                            | x86_64, aarch64                             |
| Entrypoint    | Upstream's `entrypoint.sh`, which starts cron, then Apache | Upstream's, with `--bind-address=127.0.0.1` |
| Subcontainers | `wavelog-sub` (daemon and oneshots), `wavelog-prepare-sub` | `wavelog-mariadb-sub`                       |

Startup order, each step waiting for the ones before it:

1. **`mariadb`** (daemon) and **`prepare`** (oneshot, as root) start together.
   `prepare` creates the data directories on the `main` volume, copies in the
   placeholder files the image ships in them without overwriting anything, and
   sets owner `wavelog:www-data` and group write, as upstream's Dockerfile does.
2. **`database-grants`** (oneshot) makes sure the `wavelog` database account
   accepts TCP connections from `127.0.0.1` and `%`, which a restored dump does
   not provide.
3. **`install`** (oneshot, as `wavelog`) runs the helper's `install` mode. With
   `config.php` present it does nothing. Otherwise it does what upstream's web
   installer does, from the account stored by Create Admin Account: creates the
   tables from upstream's `install/assets/install.sql` (skipped when the
   database already has Wavelog's tables), then writes `database.php` and
   `config.php` from upstream's templates.
4. **`wavelog`** (daemon). Upstream's entrypoint locks the web installer
   (`install/.lock`) because both config files exist, starts cron (which calls
   Wavelog's scheduler every minute), and runs Apache on port 80.
5. **`post-start`** (oneshot) calls Wavelog's `migrate` endpoint, which brings
   the schema up to date after an update, and on the first start loads the
   DXCC tables from Club Log through `update/dxcc`, authenticated with the cron
   token Wavelog derives from its encryption key. A failed DXCC load is logged
   and retried on the next start; it does not stop the service.

## Volume and Data Layout

Two volumes. Wavelog's data directories are subpaths of `main`, mounted over the
image's directories under `/var/www/html`.

| Volume     | Subpath    | Mount                                     | Contents                                                    |
| ---------- | ---------- | ----------------------------------------- | ----------------------------------------------------------- |
| `main`     | `config`   | `/var/www/html/application/config/docker` | `config.php`, `database.php`, `.startos-dxcc-loaded` marker |
| `main`     | `uploads`  | `/var/www/html/uploads`                   | ADIF and other files uploaded through Wavelog               |
| `main`     | `userdata` | `/var/www/html/userdata`                  | Per-user files, such as QSL card images                     |
| `main`     | `backup`   | `/var/www/html/backup`                    | Exports Wavelog's own backup page writes                    |
| `main`     | `eqsl`     | `/var/www/html/images/eqsl_card_images`   | Downloaded eQSL card images                                 |
| `main`     | —          | not mounted                               | `store.json` (package settings)                             |
| `database` | —          | `/var/lib/mysql`                          | MariaDB data directory                                      |

The image's `application/cache`, `application/logs`, `assets` and `updates`
directories are not persisted; Wavelog regenerates them.

## File Models

Two files are modeled in `startos/fileModels/`.

- **`store.json`** (JSON, `main` volume root) — the package's settings:
  `databaseRootPassword` and `databasePassword` (generated at install, never
  changed), `primaryUrl` (Set Primary URL), `adminUsername` (prefills Reset
  Password), `setup` (the first account from Create Admin Account, including
  its `password_hash()` value; cleared once `config.php` exists) and
  `callbook` (logins from Callbook Lookup; a callbook is in use while its login
  is set). Unknown keys are kept.
- **`config/config.php`** (read-only for the package) — Wavelog's own config.
  The package reads it only to tell whether Wavelog is installed. It is written
  once by the `install` oneshot from upstream's template, with a fresh
  encryption key, the first account's locator, log threshold 0, and a
  **StartOS block** appended at the end. That block reads environment
  variables set by `main.ts` and overrides, on every request: `base_url`
  (`WAVELOG_BASE_URL`, from Set Primary URL), `proxy_ips` (`WAVELOG_PROXY_IPS`,
  the StartOS gateway address), `disable_version_check` (always `true`),
  `callbook` and the callbook credentials (`WAVELOG_CALLBOOK`,
  `WAVELOG_<CALLBOOK>_USERNAME`/`_PASSWORD`, `WAVELOG_QRZCALL_TOKEN`). Hand
  edits anywhere else in the file survive; edits to the keys the block sets
  have no effect.

`database.php` is written once by the `install` oneshot and not modeled.

## Dependencies

None.

## Network Access and Interfaces

One interface. MariaDB listens on `127.0.0.1:3306` only.

| Interface id | Type | Port | Protocol | Purpose                                                |
| ------------ | ---- | ---- | -------- | ------------------------------------------------------ |
| `ui`         | `ui` | 80   | HTTP     | Wavelog's web pages and its API (`/index.php/api/...`) |

Wavelog trusts `X-Forwarded-For` and `X-Forwarded-Proto` only from the StartOS
gateway (`proxy_ips`), so it logs real client addresses and recognises HTTPS,
which it requires for "Keep me logged in". It builds every absolute URL from
`base_url`, the address chosen in Set Primary URL; pages opened at another
address of the interface still work, but their links point at the primary one.

Outbound, Wavelog itself (not the browser) contacts Club Log for DXCC data, the
configured callbooks, and LoTW, eQSL, QRZ.com, Club Log and HRDLog when those
uploads are set up in Wavelog.

## Installation and First-Run Flow

Install generates the two MariaDB passwords and raises the Create Admin Account
task, which blocks starting. Running the action stores the account; the first
start then creates the database, sets Wavelog up and loads the DXCC tables.
Upstream's web installer (`/install`) is never reachable: before setup the
service cannot start, and afterwards upstream's entrypoint locks it on every
start, so `/install` redirects to the login page.

The first account is upstream's first user: user type 99 (administrator),
language English, and a first station location named after the entered city,
with the entered callsign, locator and DXCC entity.

## Actions

- **Create Admin Account** — run once, before the first start; it is hidden
  once `config.php` exists and refuses to run if it does. Takes username,
  email, callsign, grid square, city, DXCC entity, time zone and optional
  first and last name (the DXCC and time zone lists are upstream's installer
  lists). Generates a 24-character password, hashes it with PHP's
  `password_hash()` in a temporary Wavelog container, and stores the account in
  `store.json`; nothing reaches Wavelog until the next start. Running it again
  before the first start replaces the stored account. Outputs the username
  and password.
- **Reset Password** — when a user is locked out. Requires Wavelog running,
  because it updates the `users` table directly (through the helper's `reset`
  mode in a temporary container on the package's network). Replaces that
  user's password with a new random one immediately. Fails without changing anything when no user has that
  username. Outputs the username and password.
- **Set Primary URL** — when the address Wavelog uses in its links is wrong,
  or after adding a domain. Stores the choice; Wavelog restarts with the new
  `base_url`. Also nominates that address for StartOS's Open UI control.
- **Callbook Lookup** — to use callsign lookups while logging. Each of QRZ.com,
  HamQTH, QRZCQ.com and QRZ.ru takes a username and password; QRZCALL.EU takes
  a personal access token. Enabled callbooks are tried in that order until one
  answers. Saving restarts Wavelog. Idempotent.

## Tasks

- **Create Admin Account** (`critical`) — raised while neither `config.php`
  exists nor an account is stored, which is the state after install. Running
  the action clears it. It returns only if both are gone again.
- **Set Primary URL** (`important`) — raised while no URL is chosen or the
  chosen one is no longer one of the interface's addresses. Wavelog meanwhile
  uses the preferred address (a public domain, else the `.local` address).
  Clears when a current address is chosen.

## Health Checks

- **Database** (`mariadb` daemon) — passes when MariaDB listens on port 3306.
  Grace period 2 minutes, which covers MariaDB creating its data directory on
  the first start. A failure after that means MariaDB exited: check the logs
  for a MariaDB error (a full disk, or a data directory it cannot open).
- **Web Interface** (`wavelog` daemon) — passes when Apache listens on port 80.
  Grace period 1 minute. It never runs if the `install` oneshot failed: its log
  line is one JSON object with an `error` (for example a template placeholder
  the helper does not know after an upstream bump, or no database
  connection within 2 minutes). The check does not test that Wavelog's pages
  work; a PHP error shows in the browser and in Apache's log output.

## Backups and Restore

`withMariadbDump`: a logical dump of the `wavelog` database (restorable on
either architecture), plus the whole `main` volume. That includes `config.php`
with Wavelog's encryption key, so the cron token and anything Wavelog encrypted
with it stay valid after a restore. Restore rebuilds the `database` volume from
the dump; the `database-grants` oneshot then restores TCP access for the
`wavelog` account on the first start. Nothing is excluded.

## Limitations and Differences

1. **No web installer.** The first account and station come from Create Admin
   Account; Wavelog's language for it is English, changeable in the account
   settings.
2. **Fixed settings in `config.php`.** `base_url`, `proxy_ips`,
   `disable_version_check` and the callbook settings are set by the package
   and cannot be changed by editing the file.
3. **No update check or built-in updater.** Wavelog is updated by updating
   the package.
4. **No Redis or Memcached.** Wavelog uses its default file cache.
5. **Email is not preconfigured.** Outgoing mail (password-reset emails) is
   set up in Wavelog's own admin settings, not from StartOS.
6. **The same address for every link.** Wavelog cannot build links from the
   address a page was opened at; it always uses the primary URL.

## Package Signing

Builds of this package that I publish on the Cryptosquid Registry are signed with my StartOS package signing key (Ed25519). The key, with a signature of it by my Cryptosquid GPG key and instructions to verify it, is at [The-Cryptosquid/The-Cryptosquid](https://github.com/The-Cryptosquid/The-Cryptosquid#startos-package-signing-key).

## Quick Reference for AI Consumers

```yaml
package_id: wavelog
images:
  wavelog: ghcr.io/wavelog/wavelog (upstream, unmodified)
  mariadb: mariadb (official)
architectures: [x86_64, aarch64]
subcontainers: [wavelog-sub, wavelog-prepare-sub, wavelog-mariadb-sub]
daemons: [mariadb, wavelog]
oneshots: [prepare, database-grants, install, post-start]
volumes:
  main:
    config: /var/www/html/application/config/docker
    uploads: /var/www/html/uploads
    userdata: /var/www/html/userdata
    backup: /var/www/html/backup
    eqsl: /var/www/html/images/eqsl_card_images
    store.json: not mounted
  database: /var/lib/mysql
file_models:
  - store.json (main volume)
  - config/config.php (main volume, read-only for the package)
startos_managed_env_vars:
  - WAVELOG_BASE_URL
  - WAVELOG_PROXY_IPS
  - WAVELOG_CALLBOOK
  - WAVELOG_<CALLBOOK>_USERNAME / _PASSWORD
  - WAVELOG_QRZCALL_TOKEN
dependencies: none
interfaces:
  ui: { type: ui, port: 80, protocol: http }
actions:
  - create-admin
  - reset-password
  - set-primary-url
  - callbook
tasks:
  - { action: create-admin, severity: critical }
  - { action: set-primary-url, severity: important }
health_checks:
  - mariadb
  - wavelog
backup: mariadb dump of `wavelog` + main volume
```
