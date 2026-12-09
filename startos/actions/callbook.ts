import { Callbook, storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

const { InputSpec, Value, Variants } = sdk

const disabled = { name: i18n('Disabled'), spec: InputSpec.of({}) }

const loginSpec = InputSpec.of({
  username: Value.text({
    name: i18n('Username'),
    required: true,
    default: null,
    maxLength: 256,
  }),
  password: Value.text({
    name: i18n('Password'),
    required: true,
    default: null,
    masked: true,
    maxLength: 256,
  }),
})

const loginCallbook = (name: string, description: string) =>
  Value.union({
    name,
    description,
    default: 'disabled',
    variants: Variants.of({
      disabled,
      enabled: { name: i18n('Enabled'), spec: loginSpec },
    }),
  })

const inputSpec = InputSpec.of({
  qrz: loginCallbook(
    i18n('QRZ.com'),
    i18n(
      'Your QRZ.com login: your callsign and password. Full lookups need a QRZ XML subscription.',
    ),
  ),
  hamqth: loginCallbook(
    i18n('HamQTH'),
    i18n('A free callbook. Your HamQTH username and password.'),
  ),
  qrzcq: loginCallbook(
    i18n('QRZCQ.com'),
    i18n('Your QRZCQ.com username and password.'),
  ),
  qrzru: loginCallbook(
    i18n('QRZ.ru'),
    i18n('Your QRZ.ru username and password.'),
  ),
  qrzcall: Value.union({
    name: i18n('QRZCALL.EU'),
    description: i18n(
      'A personal access token from QRZCALL.EU (My Profile → Account → API Tokens). It starts with "pat_" and needs a Data or Extra subscription.',
    ),
    default: 'disabled',
    variants: Variants.of({
      disabled,
      enabled: {
        name: i18n('Enabled'),
        spec: InputSpec.of({
          token: Value.text({
            name: i18n('Access Token'),
            required: true,
            default: null,
            masked: true,
            maxLength: 256,
            patterns: [
              {
                regex: '^pat_\\S+$',
                description: i18n('A token starting with "pat_"'),
              },
            ],
          }),
        }),
      },
    }),
  }),
})

type Input = typeof inputSpec._TYPE
type LoginId = 'qrz' | 'hamqth' | 'qrzcq' | 'qrzru'
const loginIds: LoginId[] = ['qrz', 'hamqth', 'qrzcq', 'qrzru']

export const callbook = sdk.Action.withInput(
  'callbook',
  {
    name: i18n('Callbook Lookup'),
    description: i18n(
      'Choose the callbooks Wavelog looks callsigns up in while you log (name, QTH, locator), and enter their logins. Enabled callbooks are tried in the order shown until one answers. Saving restarts Wavelog if it is running.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  },
  inputSpec,

  async ({ effects }) => {
    const cb = await storeJson.read((s) => s.callbook).once()
    if (!cb) return null
    const login = (id: LoginId) => {
      const { username, password } = cb[id]
      return username && password
        ? { selection: 'enabled' as const, value: { username, password } }
        : { selection: 'disabled' as const, value: {} }
    }
    return {
      qrz: login('qrz'),
      hamqth: login('hamqth'),
      qrzcq: login('qrzcq'),
      qrzru: login('qrzru'),
      qrzcall: cb.qrzcallToken
        ? {
            selection: 'enabled' as const,
            value: { token: cb.qrzcallToken },
          }
        : { selection: 'disabled' as const, value: {} },
    }
  },

  async ({ effects, input }) => {
    const next: Callbook = {
      qrz: { username: null, password: null },
      hamqth: { username: null, password: null },
      qrzcq: { username: null, password: null },
      qrzru: { username: null, password: null },
      qrzcallToken: null,
    }
    for (const id of loginIds) {
      const choice: Input[LoginId] = input[id]
      if (choice.selection !== 'enabled') continue
      const username = choice.value.username.trim()
      const password = choice.value.password.trim()
      if (!username || !password) {
        throw new Error(
          i18n('Enabled callbooks require a non-blank username and password.'),
        )
      }
      next[id] = { username, password }
    }
    if (input.qrzcall.selection === 'enabled') {
      next.qrzcallToken = input.qrzcall.value.token.trim()
    }
    // Every field is given, nulls included, so merge replaces the lot.
    await storeJson.merge(effects, { callbook: next })
    return null
  },
)
