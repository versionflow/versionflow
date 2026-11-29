import { validateConfig } from '@versionflow/config';
import { describe, expect, it } from 'vitest';
import {
  RELEASE_DIAGRAMS,
  type DiagramEvent,
} from '../.vitepress/theme/landing/release-diagrams';

type ReleaseEvent = Extract<DiagramEvent, { type: 'release' }>;

function releases(events: DiagramEvent[]): ReleaseEvent[] {
  return events.filter((e): e is ReleaseEvent => e.type === 'release');
}

function hasRelease(events: DiagramEvent[], lane: number, x: number): boolean {
  return releases(events).some((e) => e.lane === lane && e.x === x);
}

describe('RELEASE_DIAGRAMS', () => {
  it('has the stable, prerelease and both diagrams in that order', () => {
    expect(RELEASE_DIAGRAMS.map((d) => d.id)).toEqual([
      'stable',
      'prerelease',
      'both',
    ]);
  });

  describe.each(RELEASE_DIAGRAMS)('$id', (diagram) => {
    it('points every changeset at a release on its lane', () => {
      for (const event of diagram.events) {
        if (event.type !== 'changeset') continue;
        expect(
          hasRelease(diagram.events, event.lane, event.to),
          `changeset at lane ${String(event.lane)}, x ${String(event.x)}`,
        ).toBe(true);
      }
    });

    it('starts and ends every jump on a release', () => {
      for (const event of diagram.events) {
        if (event.type !== 'jump') continue;
        expect(hasRelease(diagram.events, ...event.from)).toBe(true);
        expect(hasRelease(diagram.events, ...event.to)).toBe(true);
      }
    });

    it('orders releases left to right within each lane', () => {
      diagram.lanes.forEach((_, lane) => {
        const xs = releases(diagram.events)
          .filter((e) => e.lane === lane)
          .map((e) => e.x);
        for (let i = 1; i < xs.length; i++) {
          expect(xs[i]).toBeGreaterThan(xs[i - 1] ?? -Infinity);
        }
      });
    });

    it('shows a config that VersionFlow accepts', () => {
      const parsed: unknown = JSON.parse(diagram.config);
      expect(parsed).toHaveProperty('releaseFlows');
      expect(validateConfig(parsed)).toEqual([]);
    });
  });
});

describe('release flows concept page', () => {
  it('shows a three-flow config that VersionFlow accepts', () => {
    const config = {
      releaseFlows: {
        sdk: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['@acme/sdk'],
        },
        app: {
          type: 'prerelease',
          stableReleaseBranch: 'stable',
          prereleaseStages: {
            nightly: { tag: 'nightly', releaseBranch: 'main' },
            beta: { tag: 'beta', releaseBranch: 'beta' },
          },
          include: ['@acme/app'],
        },
        internal: {
          type: 'stable',
          releaseBranch: 'main',
          include: ['@acme/tooling'],
        },
      },
    };
    expect(validateConfig(config)).toEqual([]);
  });
});
