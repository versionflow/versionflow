import { describe, expect, test } from 'vitest';

import { checkConfig } from '../check-config.js';

describe('checkConfig', () => {
  test('should return a valid config', () => {
    expect(
      checkConfig({
        releaseFlows: {
          product: { type: 'stable', releaseBranch: 'main', include: ['app'] },
        },
      }),
    ).toEqual({
      config: {
        releaseFlows: {
          product: { type: 'stable', releaseBranch: 'main', include: ['app'] },
        },
      },
    });
  });

  test('should return the snapshot tag without its surrounding whitespace', () => {
    expect(
      checkConfig({
        snapshot: { tag: ' pr-12 ' },
        releaseFlows: {
          product: { type: 'stable', releaseBranch: 'main', include: ['app'] },
        },
      }),
    ).toEqual({
      config: {
        snapshot: { tag: 'pr-12' },
        releaseFlows: {
          product: { type: 'stable', releaseBranch: 'main', include: ['app'] },
        },
      },
    });
  });

  test('should return the problems the schema finds', () => {
    expect(checkConfig({ releaseFlows: 'not-an-object' })).toEqual({
      problems: [
        {
          message: '"releaseFlows" must be an object, not a string',
          location: { kind: 'json', value: 'releaseFlows' },
        },
      ],
    });
  });

  test('should return the problems found across release flows', () => {
    expect(
      checkConfig({
        releaseFlows: {
          product: { type: 'stable', releaseBranch: 'main', include: ['app'] },
          tools: { type: 'stable', releaseBranch: 'main', include: ['app'] },
        },
      }),
    ).toEqual({
      problems: [
        {
          message:
            'Package "app" must not be included in multiple release flows: "product", "tools"',
          location: { kind: 'json', value: 'releaseFlows' },
        },
      ],
    });
  });
});
