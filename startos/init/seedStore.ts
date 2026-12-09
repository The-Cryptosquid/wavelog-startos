import { utils } from '@start9labs/start-sdk'
import { storeJson } from '../fileModels/store.json'
import { sdk } from '../sdk'

// The MariaDB passwords, generated once and kept for the life of the install
// (and restored with it): MariaDB fixes them when it first creates its data
// directory, and Wavelog's database.php holds the application's.
export const seedStore = sdk.setupOnInit(async (effects, kind) => {
  if (kind !== 'install') return
  const secret = () =>
    utils.getDefaultString({ charset: 'a-z,A-Z,0-9', len: 32 })
  await storeJson.merge(effects, {
    databaseRootPassword: secret(),
    databasePassword: secret(),
  })
})
