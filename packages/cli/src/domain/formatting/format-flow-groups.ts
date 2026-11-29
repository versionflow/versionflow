import { indent } from './indent.js';

type Section = {
  heading?: string;
  rows: string[];
};

/**
 * Renders flow-grouped output. Every string passed in is already styled —
 * this function owns whitespace only.
 */
export function formatFlowGroups(
  groups: {
    flow: string;
    sections: Section[];
  }[],
): string {
  const lines: string[] = [];

  for (const group of groups) {
    const populatedSections = group.sections.filter(
      (section) => section.rows.length > 0,
    );

    if (populatedSections.length === 0) {
      continue;
    }

    lines.push(group.flow);

    for (const section of populatedSections) {
      if (section.heading !== undefined) {
        lines.push(indent(1, section.heading));
      }

      for (const row of section.rows) {
        lines.push(indent(2, row));
      }
    }

    lines.push('');
  }

  return lines.join('\n');
}
