import { createAdmin } from '../actions/createAdmin'
import { configPhp } from '../fileModels/configPhp'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

export const watchSetup = sdk.setupOnInit(async (effects) => {
  // Installed means Wavelog's own config.php exists — the file Wavelog reads
  // and upstream's entrypoint locks the web installer on — not a flag of ours.
  const installed = !!(await configPhp.read((c) => !!c).const(effects))
  const pending = !!(await storeJson.read((s) => !!s.setup).const(effects))

  if (installed && pending) {
    // The install oneshot has used the stored account; drop its password hash.
    await storeJson.merge(effects, { setup: null })
    return
  }

  // Critical: Wavelog cannot start without an account to set itself up with,
  // and its web installer must never be the way in.
  if (!installed && !pending) {
    await sdk.action.createOwnTask(effects, createAdmin, 'critical', {
      reason: i18n('Create your Wavelog account before starting Wavelog.'),
    })
  }
})
