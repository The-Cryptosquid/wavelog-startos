import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

const optionalString = z.string().nullable().catch(null)

// The first account, as entered in Create Admin Account. main.ts hands it to
// the install oneshot; init clears it once Wavelog's config.php exists. The
// password is kept only as Wavelog's own password_hash() value.
const setupShape = z.looseObject({
  username: z.string(),
  passwordHash: z.string(),
  email: z.string(),
  callsign: z.string(),
  locator: z.string(),
  city: z.string(),
  dxcc: z.string(),
  timezone: z.string(),
  firstname: z.string().catch(''),
  lastname: z.string().catch(''),
})

const login = z
  .looseObject({ username: optionalString, password: optionalString })
  .catch({ username: null, password: null })

const callbookShape = z
  .looseObject({
    // A callbook is in use while its login (or token) is set; Wavelog tries
    // them in the order of `callbooks` in utils.ts.
    qrz: login,
    hamqth: login,
    qrzcq: login,
    qrzru: login,
    qrzcallToken: optionalString,
  })
  .catch({
    qrz: { username: null, password: null },
    hamqth: { username: null, password: null },
    qrzcq: { username: null, password: null },
    qrzru: { username: null, password: null },
    qrzcallToken: null,
  })

const shape = z.looseObject({
  // MariaDB credentials, generated at install (init/seedStore.ts).
  databaseRootPassword: optionalString,
  databasePassword: optionalString,
  // The address Wavelog builds its links from (Set Primary URL).
  primaryUrl: optionalString,
  // The first account's username, kept to prefill Reset Password.
  adminUsername: optionalString,
  setup: setupShape.nullable().catch(null),
  callbook: callbookShape,
})

export type Setup = z.infer<typeof setupShape>
export type Callbook = z.infer<typeof callbookShape>

export const storeJson = FileHelper.json(
  { base: sdk.volumes.main, subpath: './store.json' },
  shape,
)
