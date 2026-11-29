import type { DependencyDetails } from '../../shared/types/packages-state.js';
import { getVersionRangeType } from '../versions/index.js';
import { satisfies, validRange } from 'semver';

type DependencyEdgeEvaluation = {
  /** The dependency's new version falls outside the dependent's specifier. */
  rangeIsBroken: boolean;
  /** `workspace:*`, `workspace:^` or `workspace:~`. */
  isWildcardWorkspace: boolean;
  /**
   * Whether the specifier is something a version can be checked against: a
   * semver range, optionally behind `workspace:`, or a wildcard workspace
   * specifier. Anything else (`file:`, `link:`, `npm:` aliases, git URLs,
   * dist-tags, `workspace:<path>`) is left alone: it never breaks, never
   * forces a release and is never rewritten.
   */
  isEvaluated: boolean;
  /** Set only when `rangeIsBroken` — the specifier text that replaces the current one. */
  newVersionSpecifier?: string;
  /** Whether releasing the dependency forces a release of the dependent. */
  forcesDependentRelease: boolean;
};

/**
 * Decide what one (dependent -> dependency) edge implies once the dependency's
 * new version is known.
 */
export function evaluateDependencyEdge(
  dependencyDetails: DependencyDetails,
  newDependencyVersion: string,
): DependencyEdgeEvaluation {
  const { type, versionSpecifier } = dependencyDetails;

  const usesWorkspace = versionSpecifier.startsWith('workspace:');
  const versionWithoutProtocol = usesWorkspace
    ? versionSpecifier.replace(/^workspace:/, '')
    : versionSpecifier;

  const isWildcardWorkspace =
    usesWorkspace &&
    (versionWithoutProtocol === '*' ||
      versionWithoutProtocol === '^' ||
      versionWithoutProtocol === '~');

  const isEvaluated =
    isWildcardWorkspace || validRange(versionWithoutProtocol) !== null;

  const rangeIsBroken =
    isEvaluated &&
    !isWildcardWorkspace &&
    !satisfies(newDependencyVersion, versionWithoutProtocol);

  const newSpecifierWithoutProtocol = `${getVersionRangeType(versionWithoutProtocol)}${newDependencyVersion}`;

  return {
    isEvaluated,
    rangeIsBroken,
    isWildcardWorkspace,
    ...(rangeIsBroken
      ? {
          newVersionSpecifier: usesWorkspace
            ? `workspace:${newSpecifierWithoutProtocol}`
            : newSpecifierWithoutProtocol,
        }
      : {}),
    forcesDependentRelease:
      type !== 'dev' && (rangeIsBroken || isWildcardWorkspace),
  };
}
