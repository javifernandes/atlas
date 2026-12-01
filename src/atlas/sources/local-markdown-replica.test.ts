import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createInMemoryDataGraphStorage } from '@ontahi/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalMarkdownReplica } from './local-markdown-replica';

describe('declarative local Markdown replica', () => {
  let repoRoot: string;
  let file: string;

  beforeEach(() => {
    repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-local-replica-'));
    fs.mkdirSync(path.join(repoRoot, 'plans'));
    file = path.join(repoRoot, 'plans/a.md');
    fs.writeFileSync(file, 'first');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(repoRoot, { recursive: true, force: true });
  });

  it('resumes the inventory from storage and keeps the same content revision on touch', async () => {
    const storage = createInMemoryDataGraphStorage({ dataset: {} });
    const context = { repoRoot, workspaceId: 'atlas' };
    const first = await createLocalMarkdownReplica(context, storage).run();
    expect(first.status).toBe('accepted');

    fs.utimesSync(file, new Date('2025-01-01'), new Date('2025-01-01'));
    const resumed = createLocalMarkdownReplica(context, storage);
    const touch = await resumed.run();
    expect(touch).toMatchObject({
      status: 'accepted',
      snapshot: { frontier: { contentRevision: first.snapshot?.frontier.contentRevision } },
      metrics: { fetched: 1, changed: 0, reused: 1 },
    });
    await expect(createLocalMarkdownReplica(context, storage).run()).resolves.toMatchObject({
      metrics: { fetched: 0, changed: 0, reused: 1 },
    });
  });

  it('retains the accepted replica on a failed read and matches a full rebuild after deletion', async () => {
    const second = path.join(repoRoot, 'plans/b.md');
    fs.writeFileSync(second, 'second');
    const storage = createInMemoryDataGraphStorage({ dataset: {} });
    const context = { repoRoot, workspaceId: 'atlas' };
    const replica = createLocalMarkdownReplica(context, storage);
    const initial = await replica.run();
    fs.unlinkSync(second);
    fs.writeFileSync(file, 'new version');
    const read = vi.spyOn(fs, 'readFileSync').mockImplementationOnce(() => {
      throw new Error('unreadable');
    });
    await expect(replica.run()).resolves.toMatchObject({
      status: 'rejected', diagnostics: [{ code: 'observation-failed' }],
    });
    read.mockRestore();
    expect(await replica.current()).toEqual(initial.snapshot);

    const incremental = await replica.run();
    expect(incremental).toMatchObject({
      status: 'accepted',
      snapshot: { records: [{ id: 'plans/a.md', record: { content: 'new version' } }] },
      metrics: { fetched: 1, changed: 2, resulting: 1 },
    });
    await expect(replica.run('validation')).resolves.toMatchObject({ status: 'validated' });
    expect((await replica.run('repair')).snapshot).toEqual(incremental.snapshot);
  });

  it('validates the bytes even when the file size and mtime still match', async () => {
    const storage = createInMemoryDataGraphStorage({ dataset: {} });
    const replica = createLocalMarkdownReplica({ repoRoot, workspaceId: 'atlas' }, storage);
    const timestamp = new Date('2025-01-01');
    fs.utimesSync(file, timestamp, timestamp);
    const initial = await replica.run();
    fs.writeFileSync(file, 'other');
    fs.utimesSync(file, timestamp, timestamp);
    await expect(replica.run('validation')).resolves.toMatchObject({
      status: 'rejected', diagnostics: [{ code: 'validation-mismatch' }], metrics: { fetched: 1 },
    });
    expect(await replica.current()).toEqual(initial.snapshot);
    await expect(replica.run('repair')).resolves.toMatchObject({
      status: 'accepted', snapshot: { records: [{ record: { content: 'other' } }] },
    });
  });
});
