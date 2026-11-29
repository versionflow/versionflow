# VersionFlow

VersionFlow manages package versions and release flows in a monorepo. You write changesets, small markdown files that describe a change. The `versionflow` CLI turns them into version bumps, changelog entries and a publish. It supports stable flows and multi-stage prerelease flows, such as `nightly` then `beta` then stable.

## Install

```bash
pnpm add -D -w @versionflow/cli
```

Run it with `pnpm exec versionflow` or `npx @versionflow/cli`.

## 30-second example

```bash
versionflow init --yes --release-branch main
versionflow changeset --packages @vf/ui --message 'Add a dark theme' --bump minor --label Features
versionflow validate    # check the config and changesets, on any branch
versionflow status      # preview the release; nothing is written
versionflow version     # bump versions, update changelogs, remove the changeset
versionflow publish --yes
```

## Documentation

Read the full docs at https://versionflow.github.io/versionflow/.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the setup and the checks to run, and [ARCHITECTURE.md](ARCHITECTURE.md) for how the code is organized. Report a vulnerability as [SECURITY.md](SECURITY.md) describes.

## License

[MIT](LICENSE)
