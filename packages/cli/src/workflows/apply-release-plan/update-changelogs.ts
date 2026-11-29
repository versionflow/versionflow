import type { ReleasePlan } from '../../shared/types/release.js';
import {
  fileExists,
  readTextFile,
  writeTextFile,
} from '../../effects/fs/index.js';

export async function updateChangelogs(
  releasePlan: ReleasePlan,
  originalFiles: Record<string, string | undefined>,
): Promise<void> {
  for (const [packageName, packageReleaseInfo] of Object.entries(
    releasePlan.packagesToRelease,
  )) {
    const { changelogAbsolutePath, releaseMessagesPerCategory } =
      packageReleaseInfo;

    const changelogExists = await fileExists(changelogAbsolutePath);
    const originalContent = changelogExists
      ? await readTextFile(changelogAbsolutePath)
      : undefined;
    const trimmedOriginalContent = originalContent?.trim();

    originalFiles[changelogAbsolutePath] = originalContent;

    const newVersionEntry = [
      `## ${packageReleaseInfo.newVersion}`,
      ...Object.entries(releaseMessagesPerCategory).flatMap(
        ([category, messages]) => [
          `\n### ${category}\n`,
          ...messages.map((message) => `- ${message}`),
        ],
      ),
    ].join('\n');

    let newChangelogContent: string;

    if (changelogExists && trimmedOriginalContent) {
      const newLineIdx = trimmedOriginalContent.indexOf('\n');
      if (newLineIdx === -1) {
        // If the file has content but no new line, we can just append the new version entry
        newChangelogContent = `${trimmedOriginalContent}\n\n${newVersionEntry}\n`;
      } else {
        // Insert the new version entry after the first line (which is usually the main title)
        const firstLine = trimmedOriginalContent.slice(0, newLineIdx);
        const restOfContent = trimmedOriginalContent.slice(newLineIdx);
        newChangelogContent = `${firstLine}\n\n${newVersionEntry}${restOfContent}\n`;
      }
    } else {
      // Create new changelog content with new version entry
      newChangelogContent = `# ${packageName}\n\n${newVersionEntry}\n`;
    }

    await writeTextFile(changelogAbsolutePath, newChangelogContent);
  }
}
