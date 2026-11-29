import type z from 'zod';

/**
 * Report `tag` to zod when `getProblem` finds something wrong with it.
 *
 * @returns Whether an issue was added
 */
export function addDistTagIssue(
  tag: string,
  ctx: z.RefinementCtx,
  getProblem: (tag: string) => string | undefined,
): boolean {
  const problem = getProblem(tag);

  if (problem === undefined) {
    return false;
  }

  ctx.addIssue({ code: 'custom', message: problem });

  return true;
}
