import {
  heading,
  hint,
  searchQuery,
  selected,
} from '../domain/formatting/index.js';

import groupedCheckbox from 'inquirer-grouped-checkbox';
import { getTerminalRows } from '../effects/process/index.js';

const MIN_PAGE_SIZE = 10;

const MAX_PAGE_SIZE = 20;

const UNKNOWN_HEIGHT_PAGE_SIZE = 15;

/**
 * Share of the terminal the package list may occupy. A proportion rather than
 * "terminal height minus the rows the prompt draws around the list", so this
 * stays correct without tracking the prompt's message, filter and help lines.
 */
const TERMINAL_HEIGHT_SHARE = 2 / 3;

type PackageChoice = {
  value: string;
  name?: string;
};

export type PackageGroup = {
  key: string;
  label: string;
  packages: PackageChoice[];
};

export async function promptSelectPackages({
  message,
  groups,
  validate,
}: {
  message: string;
  groups: PackageGroup[];
  validate?: (selectedPackages: Record<string, string[]>) => string | boolean;
}): Promise<string[]> {
  const selections = await groupedCheckbox<string>({
    message,
    searchable: true,
    pageSize: resolvePageSize(getTerminalRows()),
    // With a single group its total is the overall total, so it says nothing.
    hideGroupTotals: groups.length === 1,
    groups: groups.map((group) => ({
      key: group.key,
      label: group.label,
      choices: group.packages.map((choice) => ({
        value: choice.value,
        name: choice.name ?? choice.value,
      })),
    })),
    validate,
    theme: {
      checkbox: {
        style: {
          // `highlight` styles a checked choice, not a search match.
          highlight: selected,
          groupHeader: (text: string) => heading(text),
          searchQuery,
          description: hint,
          disabledChoice: hint,
        },
      },
    },
  });

  // A package belongs to one flow, so the groups cannot overlap; the Set is
  // there so a config that says otherwise cannot report it twice.
  return Array.from(new Set(Object.values(selections).flat()));
}

function resolvePageSize(terminalRows: number | undefined): number {
  if (terminalRows === undefined) {
    return UNKNOWN_HEIGHT_PAGE_SIZE;
  }

  return Math.max(
    MIN_PAGE_SIZE,
    Math.min(MAX_PAGE_SIZE, Math.floor(terminalRows * TERMINAL_HEIGHT_SHARE)),
  );
}
