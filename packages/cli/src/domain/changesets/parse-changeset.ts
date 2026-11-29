import type { CommonProblem } from '@versionflow/config';
import yaml from 'js-yaml';

const CHANGESET_PARSE_REGEX = /\s*---([^]*?)\n\s*---(\s*(?:\n|$)[^]*)/;

type MaybeChangeset = {
  frontMatter: unknown;
  message: string;
  fileAbsolutePath: string;
};

export function parseChangeset(
  text: string,
  fileAbsolutePath: string,
): MaybeChangeset | { problem: CommonProblem } {
  const execResult = CHANGESET_PARSE_REGEX.exec(text);

  const [, frontMatterRaw, changelogMessage] = execResult || [];

  if (!execResult || frontMatterRaw == null || changelogMessage == null) {
    return {
      problem: {
        message: `Invalid changeset file format. Expected a markdown file with a YAML front matter`,
      },
    };
  }

  let parsedFrontMatter: unknown;

  try {
    parsedFrontMatter = yaml.load(frontMatterRaw || '');
  } catch (error) {
    if (error instanceof Error) {
      return {
        problem: {
          message: `Failed to parse changeset front matter: ${error.message}`,
        },
      };
    }

    throw error;
  }

  return {
    frontMatter: parsedFrontMatter,
    message: changelogMessage.trim(),
    fileAbsolutePath,
  };
}
