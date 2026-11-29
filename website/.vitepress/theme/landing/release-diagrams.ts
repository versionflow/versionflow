// Data behind the landing page's release diagrams. Every version follows the
// rules in concepts/version-bump-rules.md; the comment beside each release names
// the rule that produces it. `x` is the horizontal position in SVG units, and
// `step` orders the entrance animation.

interface Lane {
  /** The npm dist-tag the lane publishes under. */
  tag: string;
  /** The flow and branch the lane releases from. */
  sub: string;
}

export type DiagramEvent =
  | { type: 'start'; lane: number; x: number; version: string; step: number }
  | {
      type: 'changeset';
      lane: number;
      x: number;
      bump: 'patch' | 'minor' | 'major';
      /** The `x` of the release this changeset feeds. */
      to: number;
      step: number;
    }
  | {
      type: 'release';
      lane: number;
      x: number;
      version: string;
      step: number;
      final?: boolean;
    }
  | {
      type: 'jump';
      /** `[lane, x]` of the release the jump starts from. */
      from: [number, number];
      /** `[lane, x]` of the release the jump lands on. */
      to: [number, number];
      label: string;
      step: number;
    };

export interface ReleaseDiagram {
  id: 'stable' | 'prerelease' | 'both';
  name: string;
  description: string;
  lanes: Lane[];
  events: DiagramEvent[];
  /** The full `.versionflow/config.json` that produces the diagram. */
  config: string;
}

const STABLE_FLOW = `"sdk": {
      "type": "stable",
      "releaseBranch": "main",
      "include": ["@acme/sdk"]
    }`;

const PRERELEASE_FLOW = `"app": {
      "type": "prerelease",
      "stableReleaseBranch": "stable",
      "prereleaseStages": {
        "nightly": { "tag": "nightly", "releaseBranch": "main" },
        "beta": { "tag": "beta", "releaseBranch": "beta" }
      },
      "include": ["@acme/app"]
    }`;

function configWith(...flows: string[]): string {
  return `{
  "releaseFlows": {
    ${flows.join(',\n    ')}
  }
}`;
}

export const RELEASE_DIAGRAMS: ReleaseDiagram[] = [
  {
    id: 'stable',
    name: 'Stable flow',
    description:
      'One flow releases plain SemVer from one branch. Each changeset names a bump. A release takes the largest bump among the changesets since the last one.',
    lanes: [{ tag: 'latest', sub: 'sdk · branch main' }],
    events: [
      { type: 'start', lane: 0, x: 180, version: '1.4.2', step: 0 },
      { type: 'changeset', lane: 0, x: 255, bump: 'patch', to: 320, step: 1 },
      // SemVer patch.
      { type: 'release', lane: 0, x: 320, version: '1.4.3', step: 2 },
      { type: 'changeset', lane: 0, x: 410, bump: 'minor', to: 545, step: 3 },
      { type: 'changeset', lane: 0, x: 478, bump: 'patch', to: 545, step: 4 },
      // SemVer minor: the highest bump wins.
      { type: 'release', lane: 0, x: 545, version: '1.5.0', step: 5 },
      { type: 'changeset', lane: 0, x: 650, bump: 'major', to: 730, step: 6 },
      // SemVer major.
      { type: 'release', lane: 0, x: 730, version: '2.0.0', step: 7 },
    ],
    config: configWith(STABLE_FLOW),
  },
  {
    id: 'prerelease',
    name: 'Prerelease flow',
    description:
      'Changesets merged to main ship as nightlies. Merging main into beta switches the stage and resets the counter. Merge beta into stable, and the next release drops the suffix.',
    lanes: [
      { tag: 'nightly', sub: 'app · branch main' },
      { tag: 'beta', sub: 'app · branch beta' },
      { tag: 'latest', sub: 'app · branch stable' },
    ],
    events: [
      { type: 'start', lane: 2, x: 180, version: '2.0.0', step: 0 },
      { type: 'changeset', lane: 0, x: 250, bump: 'minor', to: 320, step: 1 },
      // Entering a stage from a stable version: minor bump plus `-nightly.0`.
      { type: 'release', lane: 0, x: 320, version: '2.1.0-nightly.0', step: 2 },
      { type: 'changeset', lane: 0, x: 400, bump: 'patch', to: 465, step: 3 },
      // Patch within the current stage: the counter goes up.
      { type: 'release', lane: 0, x: 465, version: '2.1.0-nightly.1', step: 4 },
      { type: 'jump', from: [0, 465], to: [1, 555], label: 'merge', step: 5 },
      // Switching stage: the merged minor changeset keeps 2.1.0 (patch is 0),
      // and the counter resets to `-beta.0`.
      { type: 'release', lane: 1, x: 555, version: '2.1.0-beta.0', step: 6 },
      { type: 'changeset', lane: 1, x: 625, bump: 'patch', to: 690, step: 7 },
      // Patch within the current stage: the counter goes up.
      { type: 'release', lane: 1, x: 690, version: '2.1.0-beta.1', step: 8 },
      { type: 'jump', from: [1, 690], to: [2, 780], label: 'promote', step: 9 },
      // Promotion on the stable branch strips the suffix.
      {
        type: 'release',
        lane: 2,
        x: 780,
        version: '2.1.0',
        step: 10,
        final: true,
      },
    ],
    config: configWith(PRERELEASE_FLOW),
  },
  {
    id: 'both',
    name: 'Both together',
    description:
      'Both flows live in one config and release on their own. The SDK keeps shipping stable versions from main while the app moves through nightly and beta.',
    lanes: [
      { tag: 'latest', sub: 'sdk · branch main' },
      { tag: 'nightly', sub: 'app · branch main' },
      { tag: 'beta', sub: 'app · branch beta' },
      { tag: 'latest', sub: 'app · branch stable' },
    ],
    events: [
      { type: 'start', lane: 0, x: 180, version: '1.4.2', step: 0 },
      { type: 'start', lane: 3, x: 180, version: '2.0.0', step: 0 },
      { type: 'changeset', lane: 0, x: 250, bump: 'patch', to: 315, step: 1 },
      // SemVer patch.
      { type: 'release', lane: 0, x: 315, version: '1.4.3', step: 2 },
      { type: 'changeset', lane: 1, x: 270, bump: 'minor', to: 340, step: 1 },
      // Entering a stage from a stable version: minor bump plus `-nightly.0`.
      { type: 'release', lane: 1, x: 340, version: '2.1.0-nightly.0', step: 2 },
      { type: 'jump', from: [1, 340], to: [2, 450], label: 'merge', step: 3 },
      // Switching stage: 2.1.0 stays, the counter resets to `-beta.0`.
      { type: 'release', lane: 2, x: 450, version: '2.1.0-beta.0', step: 4 },
      { type: 'changeset', lane: 0, x: 470, bump: 'minor', to: 540, step: 4 },
      // SemVer minor.
      { type: 'release', lane: 0, x: 540, version: '1.5.0', step: 5 },
      { type: 'changeset', lane: 2, x: 560, bump: 'patch', to: 625, step: 5 },
      // Patch within the current stage: the counter goes up.
      { type: 'release', lane: 2, x: 625, version: '2.1.0-beta.1', step: 6 },
      { type: 'changeset', lane: 0, x: 680, bump: 'patch', to: 745, step: 7 },
      // SemVer patch.
      { type: 'release', lane: 0, x: 745, version: '1.5.1', step: 8 },
      { type: 'jump', from: [2, 625], to: [3, 760], label: 'promote', step: 8 },
      // Promotion on the stable branch strips the suffix.
      {
        type: 'release',
        lane: 3,
        x: 760,
        version: '2.1.0',
        step: 9,
        final: true,
      },
    ],
    config: configWith(STABLE_FLOW, PRERELEASE_FLOW),
  },
];
