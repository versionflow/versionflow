import type { ChangesetFrontMatter } from '../../shared/types/changeset.js';
import type {
  CommonProblem,
  ReleaseFlow,
  VersionflowConfig,
} from '@versionflow/config';
import { changesetFrontMatterSchema } from './changeset-front-matter-schema.js';

export function validateChangesetSchema(
  config: VersionflowConfig,
  rawFrontMatter: unknown,
  flowNameValue: string,
):
  | { changesetFrontMatter: ChangesetFrontMatter; flowConfig: ReleaseFlow }
  | { problems: CommonProblem[] } {
  // Validate changeset structure
  const result = changesetFrontMatterSchema.safeParse(rawFrontMatter, {
    error: (issue) => {
      if (
        issue.code === 'invalid_type' &&
        issue.path?.length &&
        (issue.input === undefined || issue.input === null)
      ) {
        return `Property is required`;
      }
    },
  });

  if (!result.success) {
    const problems = result.error.issues.map((issue) => ({
      message: issue.message,
      location:
        issue.path.length > 0
          ? { kind: 'json' as const, value: issue.path.join('.') }
          : undefined,
    }));

    return { problems };
  }

  const flowConfig = config.releaseFlows[flowNameValue];

  if (!flowConfig) {
    throw new Error(
      'No flow config found while validating changeset front matter for flow: ' +
        flowNameValue +
        '. This is likely a bug in VersionFlow. Please report it to the maintainers.',
    );
  }

  return { changesetFrontMatter: result.data, flowConfig };
}
