import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

// Wavelog's own config.php, written by the install oneshot from upstream's
// template. The package never writes it; it is read only to tell whether
// Wavelog has been installed (the file exists) — the same test upstream's
// entrypoint uses to lock the web installer.
export const configPhp = FileHelper.string(
  { base: sdk.volumes.main, subpath: './config/config.php' },
  z.string(),
)
