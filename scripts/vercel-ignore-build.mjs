import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const runtimeReconciledSourcePatterns = [/^plans\/.*\.md$/u, /^atlas\/items\/.*\.md$/u];

export const isRuntimeReconciledSourcePath = filePath =>
  runtimeReconciledSourcePatterns.some(pattern => pattern.test(filePath));

export const shouldIgnoreVercelBuild = ({ changedFiles, diffAvailable }) =>
  diffAvailable &&
  changedFiles.length > 0 &&
  changedFiles.every(isRuntimeReconciledSourcePath);

const readChangedFiles = ({ previousSha, commitSha, cwd = process.cwd() }) => {
  if (!previousSha || !commitSha) return { changedFiles: [], diffAvailable: false };

  const result = spawnSync(
    'git',
    ['diff', '--name-only', '--diff-filter=ACDMRTUXB', '-z', previousSha, commitSha, '--'],
    { cwd, encoding: 'utf8' },
  );
  if (result.status !== 0) return { changedFiles: [], diffAvailable: false };

  return {
    changedFiles: result.stdout.split('\0').filter(Boolean),
    diffAvailable: true,
  };
};

export const runVercelIgnoreBuild = ({
  previousSha = process.env.VERCEL_GIT_PREVIOUS_SHA,
  commitSha = process.env.VERCEL_GIT_COMMIT_SHA ?? 'HEAD',
  cwd = process.cwd(),
  readDiff = readChangedFiles,
} = {}) => {
  const diff = readDiff({ previousSha, commitSha, cwd });
  const ignore = shouldIgnoreVercelBuild(diff);

  if (ignore) {
    console.log(
      `Skipping Vercel build: ${diff.changedFiles.length} runtime-reconciled Atlas source file(s) changed.`,
    );
    return 0;
  }

  const reason = diff.diffAvailable
    ? 'the change includes application or deployment inputs'
    : 'a complete deployment diff was unavailable';
  console.log(`Continuing Vercel build: ${reason}.`);
  return 1;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = runVercelIgnoreBuild();
}
