import type { Callbook, Setup } from './fileModels/store.json'
import { sdk } from './sdk'

// Wavelog's Apache listens here inside the container (upstream image).
export const uiPort = 80
export const uiHostId = 'ui'
export const uiInterfaceId = 'ui'

// MariaDB, reachable only from inside the package (bound to 127.0.0.1).
export const databaseHost = '127.0.0.1'
export const databasePort = 3306
export const databaseName = 'wavelog'
export const databaseUser = 'wavelog'

// Where the image keeps Wavelog. Upstream's Dockerfile sets CI_ENV=docker, so
// its config files live in application/config/docker.
export const webroot = '/var/www/html'

// Paths under webroot that hold data and are mounted from the `main` volume,
// keyed by the volume subpath that backs them. The list follows upstream's
// docker/writable-dirs, minus the cache, logs, assets, updates and install
// directories, which are regenerated or shipped with the image.
export const dataDirs = {
  config: 'application/config/docker',
  uploads: 'uploads',
  userdata: 'userdata',
  backup: 'backup',
  eqsl: 'images/eqsl_card_images',
} as const

// The helper script from assets/, mounted read-only into the Wavelog image.
export const helperPath = '/usr/local/share/startos/startos-wavelog.php'

// Users and groups the upstream image runs as: files belong to `wavelog`
// (uid 999) and group www-data, which Apache's PHP runs as.
export const fileOwner = 'wavelog:www-data'

// Language folder for the first account; changeable in Wavelog's account page.
export const defaultLanguage = 'english'

// Callbooks Wavelog supports (config.php `callbook`). All take a username and
// password except qrzcall, which takes a personal access token.
export const callbooks = ['qrz', 'hamqth', 'qrzcq', 'qrzru', 'qrzcall'] as const
export type CallbookId = (typeof callbooks)[number]

// Mounts of the Wavelog subcontainer: each data directory from the main
// volume, and the helper script from assets/.
export const wavelogMounts = () => {
  let mounts = sdk.Mounts.of().mountAssets({
    subpath: 'startos-wavelog.php',
    mountpoint: helperPath,
    type: 'file',
  })
  for (const [subpath, path] of Object.entries(dataDirs)) {
    mounts = mounts.mountVolume({
      volume: sdk.volumes.main,
      subpath,
      mountpoint: `${webroot}/${path}`,
      readonly: false,
    })
  }
  return mounts
}

// Database connection for the helper script (assets/startos-wavelog.php).
export const databaseEnv = (password: string): Record<string, string> => ({
  WL_DB_HOST: databaseHost,
  WL_DB_PORT: String(databasePort),
  WL_DB_NAME: databaseName,
  WL_DB_USER: databaseUser,
  WL_DB_PASSWORD: password,
})

// The first account, for the helper script's install mode.
export const setupEnv = (setup: Setup): Record<string, string> => ({
  WL_USERNAME: setup.username,
  WL_PASSWORD_HASH: setup.passwordHash,
  WL_EMAIL: setup.email,
  WL_CALLSIGN: setup.callsign,
  WL_LOCATOR: setup.locator,
  WL_CITY: setup.city,
  WL_DXCC: setup.dxcc,
  WL_TIMEZONE: setup.timezone,
  WL_FIRSTNAME: setup.firstname,
  WL_LASTNAME: setup.lastname,
  WL_LANGUAGE: defaultLanguage,
})

// Callbooks in use: those with a login (or token) set, in Wavelog's order.
export const activeCallbooks = (callbook: Callbook): CallbookId[] =>
  callbooks.filter((id) =>
    id === 'qrzcall'
      ? !!callbook.qrzcallToken
      : !!(callbook[id].username && callbook[id].password),
  )

// Callbook settings, read by the StartOS block at the end of config.php.
export const callbookEnv = (callbook: Callbook): Record<string, string> => {
  const active = activeCallbooks(callbook)
  const env: Record<string, string> = { WAVELOG_CALLBOOK: active.join(',') }
  for (const id of active) {
    if (id === 'qrzcall') {
      env.WAVELOG_QRZCALL_TOKEN = callbook.qrzcallToken!
    } else {
      env[`WAVELOG_${id.toUpperCase()}_USERNAME`] = callbook[id].username!
      env[`WAVELOG_${id.toUpperCase()}_PASSWORD`] = callbook[id].password!
    }
  }
  return env
}

// Runs the helper script in a temporary Wavelog container and returns its
// JSON answer. `reset` needs the database, so the service must be running:
// every subcontainer of the package shares its network, 127.0.0.1 included.
export const runHelper = async (
  effects: Parameters<typeof sdk.SubContainer.withTemp>[0],
  mode: 'hash' | 'reset',
  env: Record<string, string>,
): Promise<{ ok: boolean; error?: string; hash?: string }> =>
  sdk.SubContainer.withTemp(
    effects,
    { imageId: 'wavelog' },
    sdk.Mounts.of().mountAssets({
      subpath: 'startos-wavelog.php',
      mountpoint: helperPath,
      type: 'file',
    }),
    'wavelog-helper',
    async (sub) => {
      const res = await sub.exec(['php', helperPath, mode], {
        env,
        user: 'wavelog',
      })
      const line = String(res.stdout).trim().split('\n').pop() ?? ''
      try {
        return JSON.parse(line)
      } catch {
        return {
          ok: false,
          error: `${String(res.stderr).trim() || line || 'no output'}`,
        }
      }
    },
  )
