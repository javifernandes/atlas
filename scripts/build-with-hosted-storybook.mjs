import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const atlasRoot = process.cwd();
const publicStorybookDir = path.join(atlasRoot, 'public', 'storybook');
const temporaryRoot = await mkdtemp(path.join(tmpdir(), 'atlas-storybook-'));
const storybookOutputDir = path.join(temporaryRoot, 'storybook');

const run = (command, args, env = process.env) => {
  const result = spawnSync(command, args, {
    cwd: atlasRoot,
    env,
    stdio: 'inherit',
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited with status ${result.status}`);
  }
};

try {
  await rm(publicStorybookDir, { recursive: true, force: true });
  run('pnpm', ['exec', 'storybook', 'build', '--output-dir', storybookOutputDir]);

  await mkdir(publicStorybookDir, { recursive: true });
  await cp(storybookOutputDir, publicStorybookDir, { recursive: true });

  run('pnpm', ['build'], {
    ...process.env,
    NEXT_PUBLIC_ATLAS_STORYBOOK_URL:
      process.env.NEXT_PUBLIC_ATLAS_STORYBOOK_URL?.trim() || '/storybook',
  });
} finally {
  await rm(temporaryRoot, { recursive: true, force: true });
}
