import { primaryUrl } from '../primaryUrl'
import { sdk } from '../sdk'
import { callbook } from './callbook'
import { createAdmin } from './createAdmin'
import { resetPassword } from './resetPassword'

export const actions = sdk.Actions.of()
  .addAction(createAdmin)
  .addAction(resetPassword)
  .addAction(primaryUrl.action)
  .addAction(callbook)
