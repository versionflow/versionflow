/**
 * Writes the commit message of an output release: the tag name, an empty line
 * and a link to the source commit, ending with a newline.
 */
export function buildOutputCommitMessage(input: {
  version: string;
  sourceUrl: string;
}): string {
  return `v${input.version}\n\nSource: ${input.sourceUrl}\n`;
}
