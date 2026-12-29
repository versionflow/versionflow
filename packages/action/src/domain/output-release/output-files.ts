/**
 * The files of the output repository: `from` is relative to the package
 * directory, `to` to the output root.
 */
export const OUTPUT_FILES: { from: string; to: string }[] = [
  { from: 'README.md', to: 'README.md' },
  { from: 'CHANGELOG.md', to: 'CHANGELOG.md' },
  { from: '../../LICENSE', to: 'LICENSE' },
  { from: 'output/SECURITY.md', to: 'SECURITY.md' },
  { from: 'release-pr/action.yml', to: 'release-pr/action.yml' },
  { from: 'publish/action.yml', to: 'publish/action.yml' },
  { from: 'dist/release-pr.js', to: 'dist/release-pr.js' },
  { from: 'dist/publish.js', to: 'dist/publish.js' },
  {
    from: 'dist/THIRD-PARTY-LICENSES.txt',
    to: 'dist/THIRD-PARTY-LICENSES.txt',
  },
];
