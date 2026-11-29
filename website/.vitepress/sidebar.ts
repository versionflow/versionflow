import type { DefaultTheme } from 'vitepress';

const items = (
  group: string,
  pages: [slug: string, text: string][],
): DefaultTheme.SidebarItem[] =>
  pages.map(([slug, text]) => ({ text, link: `/${group}/${slug}` }));

export const SIDEBAR: DefaultTheme.SidebarItem[] = [
  {
    text: 'Get started',
    items: items('introduction', [
      ['what-is-versionflow', 'What is VersionFlow?'],
      ['getting-started', 'Getting started'],
      ['playground', 'Playground'],
      ['setup-with-an-agent', 'Setup with an agent'],
    ]),
  },
  {
    text: 'Guides',
    items: items('guides', [
      ['writing-changesets', 'Writing changesets'],
      ['prerelease-channel', 'Prerelease channel'],
      ['backporting', 'Backporting'],
      ['snapshot-releases', 'Snapshot releases'],
      ['same-version-packages', 'Same-version packages'],
      ['private-packages', 'Private packages'],
      ['previewing-a-release', 'Previewing a release'],
      ['releasing-from-ci', 'Releasing from CI'],
    ]),
  },
  {
    text: 'Concepts',
    items: items('concepts', [
      ['changesets', 'Changesets'],
      ['release-flows', 'Release flows'],
      ['version-bump-rules', 'Version bump rules'],
      ['flow-state', 'Flow state'],
      ['publishing', 'Publishing'],
    ]),
  },
  {
    text: 'Commands',
    items: items('commands', [
      ['init', 'init'],
      ['changeset', 'changeset'],
      ['validate', 'validate'],
      ['status', 'status'],
      ['version', 'version'],
      ['publish', 'publish'],
      ['publish-snapshot', 'publish-snapshot'],
    ]),
  },
  {
    text: 'Reference',
    items: items('reference', [
      ['config', 'Config'],
      ['changeset-file', 'Changeset file'],
      ['exit-codes', 'Exit codes'],
    ]),
  },
  {
    text: 'Changesets',
    items: [
      { text: 'VersionFlow vs Changesets', link: '/vs-changesets' },
      { text: 'Migrating from Changesets', link: '/migrating-from-changesets' },
    ],
  },
];
