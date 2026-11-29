import { createMarkdownRenderer } from 'vitepress';
import { describe, expect, it } from 'vitest';
import { promptFencePlugin } from '../.vitepress/theme/prompt/prompt-fence-plugin';

const BODY =
  'Use <T> and Array<T>, `code`, ${x} & "quotes" \'single\'.\n\nSecond paragraph.\n  indented';

async function render(md: string): Promise<string> {
  const renderer = await createMarkdownRenderer(process.cwd(), {
    config: (m) => m.use(promptFencePlugin),
  });
  return renderer.render(md);
}

describe('promptFencePlugin', () => {
  it('emits a PromptBlock whose text-encoded decodes to the exact fence body', async () => {
    const html = await render(
      '```prompt title="My \\"q\\" <title>" actions="claude,cursor"\n' +
        BODY +
        '\n```\n',
    );
    const encoded = /text-encoded="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(decodeURIComponent(encoded)).toBe(BODY);
    expect(html).toContain(":actions=\"['claude','cursor']\"");
    expect(html).toContain('<PromptBlock title="');
  });

  it('escapes the title attribute and defaults actions', async () => {
    const html = await render('```prompt title="A & <B>"\nx\n```\n');
    expect(html).toContain('title="A &amp; &lt;B&gt;"');
    expect(html).toContain(":actions=\"['claude','cursor','chatgpt']\"");
  });

  it('leaves other fences alone', async () => {
    const html = await render('```ts\nconst a = 1;\n```\n');
    expect(html).not.toContain('PromptBlock');
    expect(html).toContain('const');
  });
});
