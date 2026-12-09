import { storeJson } from './fileModels/store.json'
import { sdk } from './sdk'
import { databaseName, databaseUser } from './utils'

// A logical dump of the database, so a backup restores on a server of either
// architecture, plus the whole main volume: Wavelog's config files (with the
// encryption key its cron token derives from), uploads, user data, eQSL card
// images and the package's settings.
export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.withMariadbDump({
    imageId: 'mariadb',
    dbVolume: 'database',
    datadir: '/var/lib/mysql',
    database: databaseName,
    user: databaseUser,
    password: async () => {
      const password = await storeJson.read((s) => s.databasePassword).once()
      if (!password) throw new Error('Wavelog database password is missing')
      return password
    },
    readyTimeout: 120_000,
  }).addVolume('main'),
)
