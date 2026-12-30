import { build } from 'esbuild';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
const LICENSE_FILE = /^licen[cs]e/i;
const NODE_MODULES_SEGMENT = 'node_modules/';

// Bundles each action entry into one self-contained file in the output
// directory (`--outdir`, default `dist`) and writes the notices of the
// bundled packages next to them.
const { values } = parseArgs({ options: { outdir: { type: 'string' } } });
const OUTDIR = path.resolve(PACKAGE_DIR, values.outdir ?? 'dist');

const result = await build({
  absWorkingDir: PACKAGE_DIR,
  entryPoints: ['src/release-pr.ts', 'src/publish.ts', 'src/release.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outdir: OUTDIR,
  outExtension: { '.js': '.mjs' },
  metafile: true,
  legalComments: 'none',
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module';\nconst require = __createRequire(import.meta.url);",
  },
});

const packageDirs = new Set<string>();
for (const input of Object.keys(result.metafile.inputs)) {
  const packageDir = getPackageDir(input);
  if (packageDir !== undefined) packageDirs.add(packageDir);
}

const BLOCKS: { name: string; text: string }[] = [];
for (const packageDir of packageDirs) {
  BLOCKS.push(await readNotice(path.join(PACKAGE_DIR, packageDir)));
}
BLOCKS.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

await writeFile(
  path.join(OUTDIR, 'THIRD-PARTY-LICENSES.txt'),
  `${BLOCKS.map((block) => block.text).join('\n\n')}\n`,
  'utf-8',
);

/** The directory of the package an input path lies in, or undefined for the workspace's own files. */
function getPackageDir(input: string): string | undefined {
  const index = input.lastIndexOf(NODE_MODULES_SEGMENT);
  if (index === -1) return undefined;
  const start = index + NODE_MODULES_SEGMENT.length;
  const segments = input.slice(start).split('/');
  const nameLength = segments[0]?.startsWith('@') === true ? 2 : 1;
  return input.slice(0, start) + segments.slice(0, nameLength).join('/');
}

async function readNotice(
  directory: string,
): Promise<{ name: string; text: string }> {
  const manifest = JSON.parse(
    await readFile(path.join(directory, 'package.json'), 'utf-8'),
  ) as { name: string; version: string; license: string };
  const licenseFile = (await readdir(directory))
    .sort()
    .find((file) => LICENSE_FILE.test(file));
  if (licenseFile === undefined) {
    throw new Error(`${manifest.name} has no licence file`);
  }
  const text = (
    await readFile(path.join(directory, licenseFile), 'utf-8')
  ).trim();
  return {
    name: manifest.name,
    text: `${manifest.name}@${manifest.version} (${manifest.license})\n\n${text}`,
  };
}
