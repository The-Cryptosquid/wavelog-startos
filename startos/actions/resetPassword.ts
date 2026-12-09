import { utils } from '@start9labs/start-sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { databaseEnv, runHelper } from '../utils'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  username: Value.text({
    name: i18n('Username'),
    description: i18n('The Wavelog account whose password to replace.'),
    required: true,
    default: null,
    maxLength: 64,
  }),
})

export const resetPassword = sdk.Action.withInput(
  'reset-password',
  {
    name: i18n('Reset Password'),
    description: i18n(
      'Set a new random password for a Wavelog account, for example when you are locked out. Wavelog must be running.',
    ),
    warning: i18n(
      "The account's current password stops working as soon as this runs.",
    ),
    allowedStatuses: 'only-running',
    group: null,
    visibility: 'enabled',
  },
  inputSpec,

  async ({ effects }) => {
    const username = await storeJson.read((s) => s.adminUsername).once()
    return username ? { username } : null
  },

  async ({ effects, input }) => {
    const store = await storeJson.read().once()
    if (!store?.databasePassword) {
      throw new Error(i18n('The package settings file is missing.'))
    }
    const username = input.username.trim()
    const password = utils.getDefaultString({
      charset: 'a-z,A-Z,0-9',
      len: 24,
    })
    const res = await runHelper(effects, 'reset', {
      ...databaseEnv(store.databasePassword),
      WL_USERNAME: username,
      WL_PASSWORD: password,
    })
    if (!res.ok) {
      throw new Error(
        res.error === 'no-such-user'
          ? i18n('Wavelog has no account with that username.')
          : `${i18n('Could not reset the password.')} ${res.error ?? ''}`,
      )
    }

    return {
      version: '1',
      title: i18n('Password Reset'),
      message: i18n(
        'Sign in with this password now and save it. It is not shown again.',
      ),
      result: {
        type: 'group',
        value: [
          {
            type: 'single',
            name: i18n('Username'),
            description: null,
            value: username,
            masked: false,
            copyable: true,
            qr: false,
            launchable: false,
          },
          {
            type: 'single',
            name: i18n('Password'),
            description: null,
            value: password,
            masked: true,
            copyable: true,
            qr: false,
            launchable: false,
          },
        ],
      },
    }
  },
)
