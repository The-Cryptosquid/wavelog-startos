import { setupManifest } from '@start9labs/start-sdk'
import { long, short } from './i18n'

export const manifest = setupManifest({
  id: 'wavelog',
  title: 'Wavelog',
  license: 'MIT',
  packageRepo: 'https://github.com/The-Cryptosquid/wavelog-startos',
  upstreamRepo: 'https://github.com/wavelog/wavelog',
  marketingUrl: 'https://www.wavelog.org',
  donationUrl: null,
  description: { short, long },
  // main: Wavelog's config files, uploads, user data and package settings.
  // database: MariaDB's data directory.
  volumes: ['main', 'database'],
  images: {
    wavelog: {
      source: {
        dockerTag:
          'ghcr.io/wavelog/wavelog:3.2.6@sha256:731be913e9197584fbd6323bbc230625320b81cbdc1bd754b8055e816e4ebc94',
      },
      arch: ['x86_64', 'aarch64'],
    },
    mariadb: {
      source: {
        dockerTag:
          'mariadb:11.8.10@sha256:f9c8e1499321d4fef75cd16828bfa6e64a108710ab50c27a27e27812f22afc24',
      },
      arch: ['x86_64', 'aarch64'],
    },
  },
})
