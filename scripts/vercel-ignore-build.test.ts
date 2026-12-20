import { describe, expect, it, vi } from 'vitest';

import {
  isRuntimeReconciledSourcePath,
  runVercelIgnoreBuild,
  shouldIgnoreVercelBuild,
} from './vercel-ignore-build.mjs';

describe('Vercel ignored build step', () => {
  it.each([
    'plans/next/168-federated-items-as-queryable-entities.md',
    'plans/done/104-atlas-source-shape-v0.md',
    'atlas/items/spec-workstream-atlas/atlas-model/item.md',
  ])('recognizes %s as runtime-reconciled Atlas source content', filePath => {
    expect(isRuntimeReconciledSourcePath(filePath)).toBe(true);
  });

  it.each([
    'src/atlas/markdown/build-snapshot.ts',
    'scripts/vercel-build.sh',
    'migrations/032-example.sql',
    'README.md',
    'atlas/SOURCE-SHAPE.md',
  ])('keeps building when %s changes', filePath => {
    expect(isRuntimeReconciledSourcePath(filePath)).toBe(false);
  });

  it('ignores a build only when every changed file is runtime-reconciled source content', () => {
    expect(
      shouldIgnoreVercelBuild({
        changedFiles: ['plans/next/168-example.md', 'atlas/items/example.md'],
        diffAvailable: true,
      }),
    ).toBe(true);
    expect(
      shouldIgnoreVercelBuild({
        changedFiles: ['plans/next/168-example.md', 'src/app/page.tsx'],
        diffAvailable: true,
      }),
    ).toBe(false);
  });

  it('fails open to a build when no complete diff is available', () => {
    expect(shouldIgnoreVercelBuild({ changedFiles: [], diffAvailable: false })).toBe(false);
    expect(shouldIgnoreVercelBuild({ changedFiles: [], diffAvailable: true })).toBe(false);
  });

  it('continues the build when Vercel does not provide a previous deployment SHA', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(runVercelIgnoreBuild({ previousSha: '', commitSha: 'HEAD' })).toBe(1);
    expect(log).toHaveBeenCalledWith(
      'Continuing Vercel build: a complete deployment diff was unavailable.',
    );

    log.mockRestore();
  });

  it('returns Vercel skip code zero for a complete source-only deployment diff', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const readDiff = vi.fn().mockReturnValue({
      changedFiles: ['plans/next/168-example.md', 'atlas/items/example.md'],
      diffAvailable: true,
    });

    expect(
      runVercelIgnoreBuild({ previousSha: 'previous', commitSha: 'current', readDiff }),
    ).toBe(0);
    expect(readDiff).toHaveBeenCalledWith({
      previousSha: 'previous',
      commitSha: 'current',
      cwd: process.cwd(),
    });
    expect(log).toHaveBeenCalledWith(
      'Skipping Vercel build: 2 runtime-reconciled Atlas source file(s) changed.',
    );

    log.mockRestore();
  });

  it('returns Vercel build code one for a mixed deployment diff', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(
      runVercelIgnoreBuild({
        previousSha: 'previous',
        commitSha: 'current',
        readDiff: () => ({
          changedFiles: ['plans/next/168-example.md', 'src/app/page.tsx'],
          diffAvailable: true,
        }),
      }),
    ).toBe(1);
    expect(log).toHaveBeenCalledWith(
      'Continuing Vercel build: the change includes application or deployment inputs.',
    );

    log.mockRestore();
  });
});
