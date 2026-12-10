import { configPhp } from './fileModels/configPhp'
import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { primaryUrl } from './primaryUrl'
import { sdk } from './sdk'
import {
  callbookEnv,
  dataDirs,
  databaseEnv,
  databaseName,
  databasePort,
  databaseUser,
  fileOwner,
  helperPath,
  setupEnv,
  uiPort,
  wavelogMounts,
  webroot,
} from './utils'

// The SDK's MariaDB restore recreates the dump account for socket logins only,
// with root's password set to the account's. Wavelog connects over TCP, so make
// sure the account exists for 127.0.0.1 and '%' on every start.
const grantSql = `
  CREATE USER IF NOT EXISTS '${databaseUser}'@'%' IDENTIFIED BY '$APP_PASSWORD';
  ALTER USER '${databaseUser}'@'%' IDENTIFIED BY '$APP_PASSWORD';
  GRANT ALL PRIVILEGES ON ${databaseName}.* TO '${databaseUser}'@'%';
  CREATE USER IF NOT EXISTS '${databaseUser}'@'127.0.0.1' IDENTIFIED BY '$APP_PASSWORD';
  ALTER USER '${databaseUser}'@'127.0.0.1' IDENTIFIED BY '$APP_PASSWORD';
  GRANT ALL PRIVILEGES ON ${databaseName}.* TO '${databaseUser}'@'127.0.0.1';
`

const grantScript = `
set -eu
for pw in "$ROOT_PASSWORD" "$APP_PASSWORD"; do
  MYSQL_PWD="$pw" mariadb --protocol=socket -u root -e "${grantSql}" && exit 0
done
echo "could not authenticate to MariaDB as root" >&2
exit 1
`

// Each data directory is a subpath of the main volume mounted over the image's
// directory, which hides the placeholder files upstream ships in it (index.html
// guards against directory listings). Copy them in without overwriting, and give
// the directories the owner and group-write mode upstream's Dockerfile sets.
const prepareScript = `
set -eu
${Object.entries(dataDirs)
  .map(
    ([subpath, path]) => `
mkdir -p /data/${subpath}
cp -an ${webroot}/${path}/. /data/${subpath}/ 2>/dev/null || true
chown -R ${fileOwner} /data/${subpath}
chmod -R g+rwX /data/${subpath}`,
  )
  .join('\n')}
`

// What upstream's installer does after writing the config: bring the schema up
// to date (Wavelog also does this at each login) and, once, load the DXCC
// tables from Club Log. update/dxcc answers only Wavelog's own scheduler, which
// proves itself with an HMAC of its encryption key (cronauth_helper.php); the
// token is derived the same way here.
const postStartScript = `
set -u
BASE=http://127.0.0.1:${uiPort}/index.php
CONF=${webroot}/${dataDirs.config}
i=0
until curl -sf -o /dev/null "$BASE/migrate"; do
  i=$((i + 1)); [ "$i" -ge 30 ] && { echo "Wavelog's migration endpoint did not answer" >&2; exit 1; }
  sleep 2
done
echo "database schema is current"
MARK=$CONF/.startos-dxcc-loaded
if [ ! -e "$MARK" ]; then
  TOKEN=$(php -r 'define("BASEPATH", 1); $config = []; include $argv[1]; echo hash_hmac("sha256", "wavelog-cron-v1", $config["encryption_key"]);' "$CONF/config.php")
  if curl -sf -o /dev/null --max-time 600 -H "X-Wavelog-Auth: $TOKEN" "$BASE/update/dxcc"; then
    touch "$MARK"
    echo "loaded the DXCC tables"
  else
    echo "could not load the DXCC tables now; retrying on the next start" >&2
  fi
fi
exit 0
`

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Wavelog!'))

  const store = await storeJson.read().const(effects)
  if (!store?.databaseRootPassword || !store.databasePassword) {
    throw new Error(i18n('The package settings file is missing.'))
  }
  const installed = !!(await configPhp.read((c) => !!c).const(effects))
  if (!installed && !store.setup) {
    throw new Error(i18n('Run Create Admin Account before starting Wavelog.'))
  }
  const baseUrl = await primaryUrl.bestUsable(effects).const()
  const osIp = await sdk.getOsIp(effects)

  const mariadb = sdk.SubContainer.of(
    effects,
    { imageId: 'mariadb' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.database,
      subpath: null,
      mountpoint: '/var/lib/mysql',
      readonly: false,
    }),
    'wavelog-mariadb-sub',
  )

  // The image again with the whole main volume at /data, so the prepare step
  // sees both the image's directories and the volume's.
  const prepare = sdk.SubContainer.of(
    effects,
    { imageId: 'wavelog' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.main,
      subpath: null,
      mountpoint: '/data',
      readonly: false,
    }),
    'wavelog-prepare-sub',
  )

  const wavelog = sdk.SubContainer.of(
    effects,
    { imageId: 'wavelog' },
    wavelogMounts(),
    'wavelog-sub',
  )

  return sdk.Daemons.of(effects)
    .addDaemon('mariadb', {
      subcontainer: mariadb,
      exec: {
        // Only Wavelog, in this package, uses the database.
        command: sdk.useEntrypoint(['--bind-address=127.0.0.1']),
        runAsInit: true,
        env: {
          MARIADB_ROOT_PASSWORD: store.databaseRootPassword,
          MARIADB_DATABASE: databaseName,
          MARIADB_USER: databaseUser,
          MARIADB_PASSWORD: store.databasePassword,
        },
      },
      ready: {
        display: i18n('Database'),
        gracePeriod: 120_000,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, databasePort, {
            successMessage: i18n('MariaDB is ready'),
            errorMessage: i18n('MariaDB is not ready'),
          }),
      },
      requires: [],
    })
    .addOneshot('database-grants', {
      subcontainer: mariadb,
      exec: {
        command: ['sh', '-c', grantScript],
        user: 'root',
        env: {
          ROOT_PASSWORD: store.databaseRootPassword,
          APP_PASSWORD: store.databasePassword,
        },
      },
      requires: ['mariadb'],
    })
    .addOneshot('prepare', {
      subcontainer: prepare,
      exec: {
        command: ['sh', '-c', prepareScript],
        user: 'root',
      },
      requires: [],
    })
    .addOneshot('install', {
      subcontainer: wavelog,
      exec: {
        command: ['php', helperPath, 'install'],
        user: 'wavelog',
        env: {
          ...databaseEnv(store.databasePassword),
          ...(store.setup ? setupEnv(store.setup) : {}),
        },
      },
      requires: ['database-grants', 'prepare'],
    })
    .addDaemon('wavelog', {
      subcontainer: wavelog,
      exec: {
        // Upstream's entrypoint locks the web installer once config.php and
        // database.php exist, starts cron for Wavelog's scheduled jobs, then
        // runs Apache.
        command: sdk.useEntrypoint(),
        runAsInit: true,
        env: {
          ...(baseUrl && { WAVELOG_BASE_URL: baseUrl.replace(/\/?$/, '/') }),
          // StartOS's proxy is the only client of the web port; trust its
          // X-Forwarded-For and X-Forwarded-Proto.
          WAVELOG_PROXY_IPS: osIp,
          ...callbookEnv(store.callbook),
        },
      },
      ready: {
        display: i18n('Web Interface'),
        gracePeriod: 60_000,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, uiPort, {
            successMessage: i18n('The web interface is ready'),
            errorMessage: i18n('The web interface is not ready'),
          }),
      },
      requires: ['install'],
    })
    .addOneshot('post-start', {
      subcontainer: wavelog,
      exec: {
        command: ['sh', '-c', postStartScript],
        user: 'wavelog',
      },
      requires: ['wavelog'],
    })
})
