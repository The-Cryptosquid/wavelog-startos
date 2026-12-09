# Updating the upstream version

Upstream is two published images, both pinned by tag and digest in
`startos/manifest/index.ts`:

- **Wavelog**: `ghcr.io/wavelog/wavelog`, built by upstream for every GitHub release of
  [wavelog/wavelog](https://github.com/wavelog/wavelog). Tags are the release names
  without a `v` (`3.2.6`).
- **MariaDB**: the official `mariadb` image, on the series upstream's Docker guide uses.

## Determining the upstream version

```bash
gh release view -R wavelog/wavelog --json tagName -q .tagName
docker buildx imagetools inspect ghcr.io/wavelog/wavelog:<tag> --format '{{json .Manifest}}' | jq -r .digest
```

For MariaDB, take the newest patch tag of the series in upstream's Docker guide
(<https://docs.wavelog.org/getting-started/installation/docker/>), and its digest the same
way. Change the series only when upstream's guide does.

## Applying the bump

1. Set `images.wavelog.source.dockerTag` to `ghcr.io/wavelog/wavelog:<tag>@sha256:<digest>`.
2. Set the version in `startos/versions/current.ts` to `<tag>:0`.
3. Diff upstream's installer between the two tags. `assets/startos-wavelog.php` repeats what
   it does, and must change with it:

   ```bash
   git -C <wavelog clone> diff <old>..<new> -- install/config install/includes/core install/assets/install.sql docker
   ```

   Check the `%%FIRSTUSER_*%%` placeholders in `install.sql`, the `%…%` placeholders in
   `install/config/config.php` (the helper fails the install on one it does not know), and
   `docker/writable-dirs` against `dataDirs` in `startos/utils.ts`.
4. If the installer's time zone or DXCC lists changed (`install/index.php`), update
   `startos/installOptions.ts`.

Wavelog migrates its own database: the package calls its `migrate` endpoint on every
start.
