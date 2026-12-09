import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '3.2.6:0',
  releaseNotes: {
    en_US: 'First release of Wavelog for StartOS, packaging Wavelog 3.2.6.',
    es_ES: 'Primera versión de Wavelog para StartOS, con Wavelog 3.2.6.',
    de_DE: 'Erste Version von Wavelog für StartOS, mit Wavelog 3.2.6.',
    pl_PL: 'Pierwsze wydanie Wavelog dla StartOS, zawierające Wavelog 3.2.6.',
    fr_FR: 'Première version de Wavelog pour StartOS, avec Wavelog 3.2.6.',
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
