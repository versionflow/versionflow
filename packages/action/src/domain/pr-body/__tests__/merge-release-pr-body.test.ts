import { describe, expect, it } from 'vitest';

import { mergeReleasePrBody } from '../merge-release-pr-body.js';

const OLD_REGION =
  '<!-- versionflow:release-pr:start -->\nold\n<!-- versionflow:release-pr:end -->';
const NEW_REGION =
  '<!-- versionflow:release-pr:start -->\nnew $&\n<!-- versionflow:release-pr:end -->';

describe('mergeReleasePrBody', () => {
  it('keeps text written outside the markers', () => {
    expect(
      mergeReleasePrBody(
        `Note above\n\n${OLD_REGION}\n\nNote below`,
        NEW_REGION,
      ),
    ).toBe(`Note above\n\n${NEW_REGION}\n\nNote below`);
  });

  it('is the region when there is no body yet', () => {
    expect(mergeReleasePrBody(undefined, NEW_REGION)).toBe(NEW_REGION);
    expect(mergeReleasePrBody('', NEW_REGION)).toBe(NEW_REGION);
  });

  it('puts the region above a body without markers', () => {
    expect(mergeReleasePrBody('Hand written', NEW_REGION)).toBe(
      `${NEW_REGION}\n\nHand written`,
    );
  });
});
