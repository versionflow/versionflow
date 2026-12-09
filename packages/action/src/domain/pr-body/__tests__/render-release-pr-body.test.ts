import { describe, expect, it } from 'vitest';

import { renderReleasePrBody } from '../render-release-pr-body.js';

const INPUT = {
  header: undefined,
  footer: 'Footer text',
  cut: 'aaaaaaabbbbbbbcccccccdddddddeeeeeeefffff',
  compareUrl: 'https://github.com/o/r/compare/v1...aaaaaaa',
  behindCount: 2,
  baseBranch: 'main',
  reservedLength: 0,
  packages: [
    { name: '@o/a', currentVersion: '1.0.0', newVersion: '1.1.0' },
    { name: '@o/b', currentVersion: '2.0.0', newVersion: '2.0.1' },
  ],
  changelog: [
    {
      package: '@o/a',
      version: '1.1.0',
      entries: [{ label: 'Features', message: 'Add a thing' }],
    },
    { package: '@o/b', version: '2.0.1', entries: [] },
  ],
  commitsWithoutChangeset: [
    { sha: '1111111222222233333334444444555555566666', subject: 'chore: tidy' },
  ],
};

describe('renderReleasePrBody', () => {
  it('lays out the whole region', () => {
    expect(renderReleasePrBody(INPUT)).toMatchInlineSnapshot(`
      {
        "ok": true,
        "value": "<!-- versionflow:release-pr:start -->

      This pull request is kept by the VersionFlow release action. Merging it releases the packages below.

      **Cut:** \`aaaaaaa\` ([changes since the previous release](https://github.com/o/r/compare/v1...aaaaaaa))

      <!-- versionflow:behind:start -->
      _2 commits on \`main\` are not in this release._
      <!-- versionflow:behind:end -->

      | Package | Current | New |
      | --- | --- | --- |
      | @o/a | 1.0.0 | 1.1.0 |
      | @o/b | 2.0.0 | 2.0.1 |

      ## Changelog

      ### @o/a 1.1.0

      - **Features:** Add a thing

      <details><summary>Commits without a changeset (1)</summary>

      - chore: tidy (1111111)

      </details>

      Footer text

      <!-- versionflow:release-pr:end -->",
      }
    `);
  });

  it('leaves out what there is nothing to say about', () => {
    expect(
      renderReleasePrBody({
        ...INPUT,
        header: 'My header',
        footer: undefined,
        compareUrl: undefined,
        behindCount: 0,
        changelog: [],
        commitsWithoutChangeset: undefined,
      }),
    ).toMatchInlineSnapshot(`
      {
        "ok": true,
        "value": "<!-- versionflow:release-pr:start -->

      My header

      **Cut:** \`aaaaaaa\`

      <!-- versionflow:behind:start -->
      <!-- versionflow:behind:end -->

      | Package | Current | New |
      | --- | --- | --- |
      | @o/a | 1.0.0 | 1.1.0 |
      | @o/b | 2.0.0 | 2.0.1 |

      <!-- versionflow:release-pr:end -->",
      }
    `);
  });

  it('counts a single commit behind in the singular', () => {
    const result = renderReleasePrBody({ ...INPUT, behindCount: 1 });
    expect(result.ok && result.value).toContain(
      '_1 commit on `main` is not in this release._',
    );
  });

  it('drops the commit list first, then the changelog', () => {
    const big = renderReleasePrBody({
      ...INPUT,
      commitsWithoutChangeset: Array.from({ length: 700 }, () => ({
        sha: '1111111222222233333334444444555555566666',
        subject: 'x'.repeat(100),
      })),
    });
    expect(big).toMatchObject({ ok: true });
    expect(big.ok && big.value.length).toBeLessThanOrEqual(65_536);
    expect(big.ok && big.value).toContain(
      '_The commit list was left out: the description would be too long._',
    );
    expect(big.ok && big.value).toContain('## Changelog');
  });

  it('drops the changelog when it is too long without the commit list', () => {
    const big = renderReleasePrBody({
      ...INPUT,
      changelog: [
        {
          package: '@o/a',
          version: '1.1.0',
          entries: [{ label: 'Features', message: 'y'.repeat(70_000) }],
        },
      ],
    });
    expect(big.ok && big.value.length).toBeLessThanOrEqual(65_536);
    expect(big.ok && big.value).toContain(
      '_The changelog entries were left out: the description would be too long._',
    );
    expect(big.ok && big.value).not.toContain('yyy');
    expect(big.ok && big.value).toContain('| @o/a | 1.0.0 | 1.1.0 |');
  });

  it('fails when the slots leave no room', () => {
    expect(
      renderReleasePrBody({ ...INPUT, header: 'x'.repeat(70_000) }),
    ).toEqual({
      ok: false,
      problems: [
        '`body-header`, `body-footer` and the package table are longer than 65,536 characters together.',
      ],
    });
  });

  it('leaves room for the text outside the region', () => {
    const input = {
      ...INPUT,
      changelog: [
        {
          package: '@o/a',
          version: '1.1.0',
          entries: [{ label: 'Features', message: 'y'.repeat(60_000) }],
        },
      ],
    };
    const alone = renderReleasePrBody(input);
    const besideText = renderReleasePrBody({
      ...input,
      reservedLength: 10_000,
    });
    expect(alone.ok && alone.value).toContain('yyy');
    expect(besideText.ok && besideText.value.length).toBeLessThanOrEqual(
      55_536,
    );
    expect(besideText.ok && besideText.value).toContain(
      '_The changelog entries were left out: the description would be too long._',
    );
  });

  it('fails when the text outside the region leaves no room', () => {
    expect(renderReleasePrBody({ ...INPUT, reservedLength: 65_500 })).toEqual({
      ok: false,
      problems: [
        '`body-header`, `body-footer`, the package table and the text added to the description by hand are longer than 65,536 characters together.',
      ],
    });
  });

  it('keeps the table and the lists whole around pipes and line breaks', () => {
    const result = renderReleasePrBody({
      ...INPUT,
      packages: [
        { name: 'a|b\nc', currentVersion: '1.0.0', newVersion: '1.1.0' },
      ],
      changelog: [
        {
          package: 'a|b\nc',
          version: '1.1.0',
          entries: [{ label: 'Fixes', message: 'First\r\nsecond | third' }],
        },
      ],
      commitsWithoutChangeset: [
        { sha: '1111111222', subject: 'one\ntwo | three' },
      ],
    });
    expect(result.ok && result.value).toContain('| a\\|b c | 1.0.0 | 1.1.0 |');
    expect(result.ok && result.value).toContain('### a|b c 1.1.0');
    expect(result.ok && result.value).toContain(
      '- **Fixes:** First\n  second | third',
    );
    expect(result.ok && result.value).toContain('- one two | three (1111111)');
  });
});
