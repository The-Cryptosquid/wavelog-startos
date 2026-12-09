import { utils } from '@start9labs/start-sdk'
import { configPhp } from '../fileModels/configPhp'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { defaultTimezone, dxccEntities, timezones } from '../installOptions'
import { sdk } from '../sdk'
import { runHelper } from '../utils'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  username: Value.text({
    name: i18n('Username'),
    description: i18n('The name you sign in to Wavelog with.'),
    required: true,
    default: 'admin',
    maxLength: 32,
    patterns: [
      {
        regex: '^[A-Za-z0-9._-]{3,32}$',
        description: i18n('3 to 32 letters, digits, ".", "_" or "-"'),
      },
    ],
  }),
  email: Value.text({
    name: i18n('Email'),
    description: i18n(
      'Your email address. Wavelog sends password-reset links to it once email is set up in its admin settings.',
    ),
    required: true,
    default: null,
    inputmode: 'email',
    maxLength: 254,
    patterns: [
      {
        regex: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$',
        description: i18n('An email address'),
      },
    ],
  }),
  callsign: Value.text({
    name: i18n('Callsign'),
    description: i18n(
      'Your amateur radio callsign. Wavelog also creates your first station location with it.',
    ),
    required: true,
    default: null,
    maxLength: 32,
    patterns: [
      {
        regex: '^[A-Za-z0-9/]{3,32}$',
        description: i18n('Letters, digits and "/" only'),
      },
    ],
  }),
  locator: Value.text({
    name: i18n('Grid Square'),
    description: i18n(
      'The Maidenhead locator of your station, 4, 6 or 8 characters (for example IN80 or IN80do).',
    ),
    required: true,
    default: null,
    maxLength: 8,
    patterns: [
      {
        regex: '^[A-Ra-r]{2}[0-9]{2}([A-Xa-x]{2}([0-9]{2})?)?$',
        description: i18n('A 4-, 6- or 8-character Maidenhead locator'),
      },
    ],
  }),
  city: Value.text({
    name: i18n('City'),
    description: i18n(
      'Where your station is. Wavelog also names your first station location after it.',
    ),
    required: true,
    default: null,
    maxLength: 64,
  }),
  dxcc: Value.select({
    name: i18n('DXCC Entity'),
    description: i18n(
      'The DXCC entity (country) of your station. Awards and statistics count from it.',
    ),
    default: Object.keys(dxccEntities)[0],
    values: dxccEntities,
  }),
  timezone: Value.select({
    name: i18n('Time Zone'),
    default: defaultTimezone,
    values: timezones,
  }),
  firstname: Value.text({
    name: i18n('First Name'),
    required: false,
    default: null,
    maxLength: 64,
  }),
  lastname: Value.text({
    name: i18n('Last Name'),
    required: false,
    default: null,
    maxLength: 64,
  }),
})

export const createAdmin = sdk.Action.withInput(
  'create-admin',

  async ({ effects }) => {
    const installed = !!(await configPhp.read((c) => !!c).const(effects))
    return {
      name: i18n('Create Admin Account'),
      description: i18n(
        'Create the first Wavelog account, with administrator rights, and your first station location. Wavelog sets itself up with it on its next start.',
      ),
      warning: null,
      allowedStatuses: 'only-stopped',
      group: null,
      visibility: installed ? 'hidden' : 'enabled',
    }
  },

  inputSpec,

  async ({ effects }) => {
    const setup = await storeJson.read((s) => s.setup).once()
    if (!setup) return null
    return {
      username: setup.username,
      email: setup.email,
      callsign: setup.callsign,
      locator: setup.locator,
      city: setup.city,
      dxcc: setup.dxcc,
      timezone: setup.timezone,
      firstname: setup.firstname || null,
      lastname: setup.lastname || null,
    }
  },

  async ({ effects, input }) => {
    if (await configPhp.read((c) => !!c).once()) {
      throw new Error(
        i18n('Wavelog is already set up. Use Reset Password instead.'),
      )
    }
    const password = utils.getDefaultString({
      charset: 'a-z,A-Z,0-9',
      len: 24,
    })
    const hashed = await runHelper(effects, 'hash', { WL_PASSWORD: password })
    if (!hashed.ok || !hashed.hash) {
      throw new Error(
        `${i18n('Could not hash the password.')} ${hashed.error ?? ''}`,
      )
    }
    await storeJson.merge(effects, {
      adminUsername: input.username.trim(),
      setup: {
        username: input.username.trim(),
        passwordHash: hashed.hash,
        email: input.email.trim(),
        callsign: input.callsign.trim().toUpperCase(),
        locator: input.locator.trim().toUpperCase(),
        city: input.city.trim(),
        dxcc: input.dxcc,
        timezone: input.timezone,
        firstname: input.firstname?.trim() ?? '',
        lastname: input.lastname?.trim() ?? '',
      },
    })

    return {
      version: '1',
      title: i18n('Admin Account Created'),
      message: i18n(
        'Start Wavelog and sign in with these. Save the password now: it is not shown again. You can change it in Wavelog under your account.',
      ),
      result: {
        type: 'group',
        value: [
          {
            type: 'single',
            name: i18n('Username'),
            description: null,
            value: input.username.trim(),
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
