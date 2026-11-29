import { describe, expect, it } from 'vitest';

import { rebuildDecision } from '../src/rebuild-decision.js';

const BASE = { playgroundExists: true, assumeYes: false, interactive: true };

describe('rebuildDecision', () => {
  it('proceeds without asking when there is no playground yet', () => {
    expect(rebuildDecision({ ...BASE, playgroundExists: false })).toEqual({
      kind: 'proceed',
    });
  });

  it('proceeds without asking when --yes is given', () => {
    expect(rebuildDecision({ ...BASE, assumeYes: true })).toEqual({
      kind: 'proceed',
    });
  });

  it('asks before replacing an existing playground', () => {
    expect(rebuildDecision(BASE)).toEqual({ kind: 'ask' });
  });

  it('refuses rather than replacing an existing playground unattended', () => {
    // A scripted or piped run has nobody to answer the prompt. Assuming "yes"
    // there is the case the confirmation exists to prevent, so it refuses and
    // names the flag that means "yes, I know".
    const decision = rebuildDecision({ ...BASE, interactive: false });

    expect(decision.kind).toBe('refuse');
    expect(decision.kind === 'refuse' && decision.reason).toContain('--yes');
  });

  it('still proceeds unattended when --yes is given', () => {
    expect(
      rebuildDecision({ ...BASE, interactive: false, assumeYes: true }),
    ).toEqual({ kind: 'proceed' });
  });
});
