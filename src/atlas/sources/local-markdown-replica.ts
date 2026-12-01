import { createHash } from 'node:crypto';
import path from 'node:path';

import { field, type ReplicatedCollectionStorageCapability } from '@ontahi/core';
import {
  createReplicatedEntitySourceRunner,
  entity,
  type ReplicatedEntityCollectionSource,
} from '@ontahi/core/runtime/server';

import { observeLocalSourceInventory, type FileMetadata } from './local-source-inventory';

type FileRecord = { id: string; content: string; hash: string };
type FileFrontier = {
  files: [string, FileMetadata][];
  contentRevision: string;
};
type FileSourceContext = { repoRoot: string; workspaceId: string; hints?: readonly string[] };

const digest = (value: string) => createHash('sha256').update(value).digest('hex');

const localMarkdownFiles = {
  project: (records: readonly FileRecord[]) => records,
  collection: ({ repoRoot, workspaceId, hints }: FileSourceContext) => ({
    collectionId: `atlas:local-markdown:${workspaceId}:${digest(path.resolve(repoRoot))}`,
    observer: {
      observe: async (previous, mode) => {
        const incremental = mode === 'incremental';
        const { inventory, changes, filesRead } = observeLocalSourceInventory(
          repoRoot,
          new Map(incremental ? previous?.files : undefined),
          { full: !incremental, hints },
        );
        const files: FileFrontier['files'] = [...inventory]
          .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
          .map(([id, { mtimeMs, size, hash }]) => [id, { mtimeMs, size, hash }]);
        return {
          changes: changes.map(change => {
            if (change.kind === 'remove') return change;
            const file = inventory.get(change.id);
            if (!file || !('content' in file)) {
              throw new Error(`Missing observed content for ${change.id}.`);
            }
            return { kind: 'put' as const, id: change.id, record: {
              id: change.id, hash: file.hash, content: file.content,
            } };
          }),
          targetFrontier: {
            files,
            contentRevision: digest(JSON.stringify(files.map(([id, { hash }]) => [id, hash]))),
          },
          diagnostics: [],
          fetched: filesRead,
          completeness: incremental ? 'candidate' : 'complete',
        };
      },
    },
  }),
} satisfies ReplicatedEntityCollectionSource<FileSourceContext, FileRecord, FileFrontier, FileRecord>;

// The watcher supplies accepted files to Workspace materialization. Replica records stay internal.
const LocalMarkdownFile = entity({
  name: 'LocalMarkdownFile',
  fields: { id: field.id(), content: field.string(), hash: field.string() },
  replicated: { source: localMarkdownFiles },
});

export const createLocalMarkdownReplica = (
  context: FileSourceContext,
  activeStorage: ReplicatedCollectionStorageCapability,
) => createReplicatedEntitySourceRunner(LocalMarkdownFile, context, { activeStorage });
