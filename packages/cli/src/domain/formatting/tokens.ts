import { Chalk } from 'chalk';

/**
 * Every ANSI code the CLI writes goes through this instance, at the level
 * chalk detects for stdout. chalk honours `FORCE_COLOR` but ignores
 * `NO_COLOR`; see `disableColor`.
 */
const colors = new Chalk();

/**
 * The single source of truth for color decisions.
 */
export const tokens = {
  emphasis: colors.bold,
  muted: colors.dim,
  danger: colors.red,
  success: colors.green,
  warning: colors.yellow,
  accent: colors.cyan,
  channel: colors.magenta,
  /** The colour switch named in ARCHITECTURE.md#side-effects. */
  disableColor(): void {
    colors.level = 0;
  },
} as const;
