import fs from 'node:fs';
import path from 'node:path';

import type { Pool } from 'pg';

import { createAtlasPostgresApplication } from '../persistence/postgres-application';
import { loadAtlasProjectionInput } from './load-atlas-projection';
import {
  createAtlasWorkspaceModelProviderResolver,
} from './model-provider';
import { createAtlasSecretStore } from './secret-store';
import { observeImportedMergeAncestors, reconcileAtlasWorkspaceSources } from '../workspace/workspace-source-reconciliation';
import { createAtlasAgentRuntime, isAtlasAgentWorkspaceEnabled } from './agent-provider';
import { createGitHubChangeDeliveryPublisher } from '../github/change-delivery-publisher';

export const getAtlasRepoRoot = () => {
  const cwd = process.cwd();

  if (
    fs.existsSync(path.join(cwd, 'package.json')) ||
    fs.existsSync(path.join(cwd, 'atlas.sources.local.yaml'))
  ) {
    return cwd;
  }

  return path.resolve(cwd, '..');
};

export const createAtlasPostgresComposition = (input: {
  invalidatePresentation?: () => void;
  invalidateRepository?: (repositoryFullName: string) => void;
  pool: Pick<Pool, 'connect' | 'query'>;
  repoRoot?: string;
}) => {
  const repoRoot = input.repoRoot ?? getAtlasRepoRoot();

  return createAtlasPostgresApplication({
    agentRuntime: createAtlasAgentRuntime() ?? undefined,
    agentWorkspaceEnabled: workspaceId => isAtlasAgentWorkspaceEnabled(workspaceId),
    changeDeliveryPublisher: createGitHubChangeDeliveryPublisher(),
    assistantProvider: createAtlasWorkspaceModelProviderResolver({
      pool: input.pool,
      secretStore: createAtlasSecretStore(),
    }),
    pool: input.pool,
    reconcileWorkspaceSources: async ({ workspaceId, sources }, activeStorage) =>
      observeImportedMergeAncestors(input.pool, workspaceId,
        await reconcileAtlasWorkspaceSources({ activeStorage, repoRoot, sources })),
    loadProjection: async (request, baseline, reconciliationObserver, activeStorage) => {
      if (request.webhook) {
        input.invalidateRepository?.(request.webhook.repositoryFullName);
      }

      return loadAtlasProjectionInput({
        baseline,
        mergedPullRequest: request.webhook && 'number' in request.webhook
          ? request.webhook
          : undefined,
        expectedBaseRevision:
          request.webhook && 'before' in request.webhook
            ? request.webhook.before
            : undefined,
        preferRemoteAtlas: process.env.NODE_ENV === 'production',
        providerDeliveryId: request.webhook?.deliveryId,
        activeStorage,
        reconciliationObserver,
        repositoryFullName: request.webhook?.repositoryFullName,
        repoRoot,
      });
    },
    invalidatePresentation: input.invalidatePresentation,
  });
};
