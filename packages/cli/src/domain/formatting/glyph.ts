import { tokens } from './tokens.js';

/**
 * Status must never be signalled by color alone, so these survive stripping.
 */
export const glyph = {
  get success() {
    return tokens.success('✓');
  },
  get failure() {
    return tokens.danger('✗');
  },
  get skipped() {
    return tokens.warning('•');
  },
  get warning() {
    return tokens.warning('!');
  },
  get pending() {
    return tokens.muted('+');
  },
} as const;
