import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'
import { uiHostId, uiInterfaceId } from './utils'

// Wavelog builds every link from one address (config.php `base_url`): its
// pages, public logbook and QSL links, API URLs it shows for logging software,
// and password-reset emails.
export const primaryUrl = sdk.setupPrimaryUrl({
  id: 'set-primary-url',
  hostId: uiHostId,
  interfaceId: uiInterfaceId,
  metadata: {
    name: i18n('Set Primary URL'),
    description: i18n(
      'Choose the address Wavelog uses in its links, its API URLs and password-reset emails. Saving restarts Wavelog if it is running.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  },
  field: { name: i18n('URL'), description: null },
  get: storeJson.read((s) => s.primaryUrl),
  set: async (effects, url) => {
    await storeJson.merge(effects, { primaryUrl: url })
  },
})

export const primaryUrlTask = primaryUrl.setupTask('important', {
  reason: i18n(
    'Choose the address Wavelog uses in its links. Until you do, it uses the preferred one.',
  ),
})
