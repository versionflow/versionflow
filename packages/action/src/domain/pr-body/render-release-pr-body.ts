import type { ParseResult } from '../../shared/types/parse-result.js';
import { DEFAULT_BODY_HEADER } from './default-body-header.js';
import { MAX_BODY_LENGTH } from './max-body-length.js';
import type { ReleasePrBodyInput } from './release-pr-body-input.js';
import { RELEASE_PR_BODY_MARKERS } from './release-pr-body-markers.js';
import { renderBehindBlock } from './render-behind-block.js';

const CHANGELOG_LEFT_OUT =
  '_The changelog entries were left out: the description would be too long._';
const COMMITS_LEFT_OUT =
  '_The commit list was left out: the description would be too long._';

/**
 * The marked region of the release pull request description, at most 65,536
 * characters together with `reservedLength`. The commit list is left out first,
 * then the changelog entries; a problem when it is still too long.
 */
export function renderReleasePrBody(
  input: ReleasePrBodyInput,
): ParseResult<string> {
  const changelog = renderChangelog(input.changelog);
  const commits = renderCommits(input.commitsWithoutChangeset);
  const shortChangelog = changelog && CHANGELOG_LEFT_OUT;
  const shortCommits = commits && COMMITS_LEFT_OUT;
  const attempts = [
    [changelog, commits],
    [changelog, shortCommits],
    [shortChangelog, shortCommits],
  ];

  for (const sections of attempts) {
    const region = [
      RELEASE_PR_BODY_MARKERS.region.start,
      input.header ?? DEFAULT_BODY_HEADER,
      renderCut(input),
      renderBehindBlock(input),
      renderPackageTable(input.packages),
      ...sections,
      input.footer,
      RELEASE_PR_BODY_MARKERS.region.end,
    ]
      .filter((section) => section !== undefined)
      .join('\n\n');
    if (region.length + input.reservedLength <= MAX_BODY_LENGTH) {
      return { ok: true, value: region };
    }
  }

  return {
    ok: false,
    problems: [
      input.reservedLength === 0
        ? '`body-header`, `body-footer` and the package table are longer than 65,536 characters together.'
        : '`body-header`, `body-footer`, the package table and the text added to the description by hand are longer than 65,536 characters together.',
    ],
  };
}

function renderCut({ cut, compareUrl }: ReleasePrBodyInput): string {
  const line = `**Cut:** \`${cut.slice(0, 7)}\``;
  return compareUrl === undefined
    ? line
    : `${line} ([changes since the previous release](${compareUrl}))`;
}

function renderPackageTable(packages: ReleasePrBodyInput['packages']): string {
  return [
    '| Package | Current | New |',
    '| --- | --- | --- |',
    ...packages.map(
      ({ name, currentVersion, newVersion }) =>
        `| ${toOneLine(name).replaceAll('|', '\\|')} | ${currentVersion} | ${newVersion} |`,
    ),
  ].join('\n');
}

function renderChangelog(
  changelog: ReleasePrBodyInput['changelog'],
): string | undefined {
  const releases = changelog
    .filter(({ entries }) => entries.length > 0)
    .map((release) =>
      [
        `### ${toOneLine(release.package)} ${release.version}`,
        '',
        ...release.entries.map(
          ({ label, message }) =>
            // Indented lines stay inside the list item.
            `- **${toOneLine(label)}:** ${message.trim().replace(/\r?\n/g, '\n  ')}`,
        ),
      ].join('\n'),
    );
  return releases.length === 0
    ? undefined
    : ['## Changelog', ...releases].join('\n\n');
}

function renderCommits(
  commits: ReleasePrBodyInput['commitsWithoutChangeset'],
): string | undefined {
  if (commits === undefined || commits.length === 0) return undefined;
  return [
    `<details><summary>Commits without a changeset (${String(commits.length)})</summary>`,
    '',
    ...commits.map(
      ({ sha, subject }) => `- ${toOneLine(subject)} (${sha.slice(0, 7)})`,
    ),
    '',
    '</details>',
  ].join('\n');
}

function toOneLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ');
}
