const INDENT_UNIT = '  ';

export function indent(level: number, text: string): string {
  return INDENT_UNIT.repeat(level) + text;
}
