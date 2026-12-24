import type { ReplicatedCollectionStorageCapability } from '@ontahi/core';
import type { Pool } from 'pg';
import { getAtlasGitHubRequestHeaders } from '../github/installation-client';

import { loadAtlasPullRequestEvidenceObservation } from '../github/load-pull-request-evidence';
import { createHash } from 'node:crypto';

import { buildAtlasOntahiDataset, buildAtlasOntahiDatasetFromSource } from '../domain/atlas-application';
import type { materializeAtlasParsedRecords } from '../markdown/parsed-record-materialization';
import {
  type AtlasGitHubEvidenceSource,
  type AtlasObservedPullRequest,
} from '../github/pull-request-evidence';
import { parseGitHubRepositoryName } from '../github/repository';
import type { PlanWorkstreamSnapshot } from '../model/snapshot';
import {
  loadAtlasSourceDefinitions,
  loadAtlasSourceSetObservation,
  type AtlasLoadedSourceRevision,
  type AtlasMarkdownFile,
  type AtlasSource,
} from '../sources/markdown-source';
import { normalizeAtlasSourceRecord } from '../sources/normalized-source';

export const ATLAS_WORKSPACE_SOURCE_RECONCILIATION_RESOURCE =
  'atlas.workspace.source-reconciliation';

export type AtlasWorkspaceSourceReconciliationInput = {
  sources: Array<Pick<AtlasSource, 'id' | 'ref' | 'repository'>>;
  workspaceId: string;
};

export type AtlasWorkspaceSourceReconciliationResult = {
  observedAt: string;
  snapshot: PlanWorkstreamSnapshot;
  sourceRevisionSetHash: string;
  sourceRevisions: AtlasLoadedSourceRevision[];
};

export type AtlasWorkspaceSourceReconciler = {
  reconcile(
    input: AtlasWorkspaceSourceReconciliationInput,
  ): Promise<AtlasWorkspaceSourceReconciliationResult>;
};

export const observeImportedMergeAncestors = async (
  pool: Pick<Pool, 'query'>,
  workspaceId: string,
  result: AtlasWorkspaceSourceReconciliationResult,
  fetcher: typeof fetch = fetch,
): Promise<AtlasWorkspaceSourceReconciliationResult> => {
  const { rows } = await pool.query<{ source_id: string; repository: string; provider_revision: string }>(
    `SELECT DISTINCT outbound.source_id, outbound.repository, delivery.provider_revision
     FROM atlas_change_deliveries delivery
     JOIN atlas_outbound_changes outbound ON outbound.id = delivery.outbound_change_id
     WHERE delivery.workspace_id = $1 AND delivery.status = 'merged'
       AND delivery.provider = 'github' AND delivery.mode = 'pull-request'
       AND delivery.provider_revision IS NOT NULL`,
    [workspaceId],
  );
  const sourceRevisions = await Promise.all(result.sourceRevisions.map(async revision => {
    const repository = revision.repository;
    if (!repository || revision.revisionKind !== 'git') return revision;
    const candidates = rows.filter(row => row.source_id === revision.sourceId
      && row.repository.toLowerCase() === repository.toLowerCase()
      && row.provider_revision !== revision.revision);
    const ancestors: string[] = [];
    for (const candidate of candidates) {
      try {
        const repo = repository.split('/').map(encodeURIComponent).join('/');
        const range = [candidate.provider_revision, revision.revision].map(encodeURIComponent).join('...');
        const response = await fetcher(`https://api.github.com/repos/${repo}/compare/${range}`, {
          headers: await getAtlasGitHubRequestHeaders({ repositoryFullName: repository, fetcher }),
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok && (await response.json()).status === 'ahead') {
          ancestors.push(candidate.provider_revision);
        }
      } catch (error) {
        console.warn('Could not verify GitHub merge ancestry', error);
      }
    }
    return { ...revision, mergeAncestors: ancestors };
  }));
  return { ...result, sourceRevisions };
};

export const reconcileAtlasWorkspaceSources = async (input: {
  localSourceFiles?: readonly AtlasMarkdownFile[];
  parseSource?: (input: Parameters<typeof materializeAtlasParsedRecords>[0]) =>
    Promise<Awaited<ReturnType<typeof materializeAtlasParsedRecords>>['source']>;
  fetcher?: typeof fetch;
  observePullRequestEvidence?: (input: {
    sources: AtlasGitHubEvidenceSource[];
  }) => Promise<{
    failures: Array<{ repositoryFullName: string; message: string }>;
    pullRequests: AtlasObservedPullRequest[];
  }>;
  activeStorage?: ReplicatedCollectionStorageCapability;
  repoRoot: string;
  sources: AtlasWorkspaceSourceReconciliationInput['sources'];
}): Promise<AtlasWorkspaceSourceReconciliationResult> => {
  const configuredSources =
    process.env.NODE_ENV === 'production' ? [] : loadAtlasSourceDefinitions(input.repoRoot);
  const sources = input.sources.map(source => {
    const configuredSource = configuredSources.find(candidate => candidate.id === source.id);

    if (configuredSource?.localRoot) {
      return { ...source, localRoot: configuredSource.localRoot };
    }

    return source.id === 'atlas' && process.env.NODE_ENV !== 'production'
      ? { ...source, localRoot: '.' }
      : source;
  });
  const evidenceSources = sources.flatMap(source => {
    const repositoryFullName = parseGitHubRepositoryName(source.repository);

    return repositoryFullName ? [{ repositoryFullName, sourceId: source.id }] : [];
  });
  const observePullRequestEvidence = input.observePullRequestEvidence ??
    (input.activeStorage
      ? ({ sources: selectedSources }: { sources: AtlasGitHubEvidenceSource[] }) =>
          loadAtlasPullRequestEvidenceObservation({
            fetcher: input.fetcher,
            activeStorage: input.activeStorage,
            repoRoot: input.repoRoot,
            sources: selectedSources,
          })
      : async () => ({ failures: [], pullRequests: [] }));
  const [observation, evidenceObservation] = await Promise.all([
    loadAtlasSourceSetObservation({
      fetcher: input.fetcher, repoRoot: input.repoRoot, sources, localSourceFiles: input.localSourceFiles,
    }),
    observePullRequestEvidence({ sources: evidenceSources }),
  ]);
  const observedSourceIds = new Set(
    observation.sourceRevisions.map(revision => revision.sourceId),
  );
  const emptySources = sources.filter(source => !observedSourceIds.has(source.id));
  if (emptySources.length > 0) {
    throw new Error(
      `No Atlas plans or items were found in ${emptySources
        .map(source => source.repository)
        .join(', ')}. Expected plans, Atlas Items, or an atlas.package.md manifest.`,
    );
  }
  if (evidenceObservation.failures.length > 0) {
    throw new Error(
      `Could not observe Workspace implementation evidence from ${evidenceObservation.failures
        .map(failure => `${failure.repositoryFullName}: ${failure.message}`)
        .join('; ')}`,
    );
  }
  const records = observation.files.map(normalizeAtlasSourceRecord);
  const sourceRevisions = observation.sourceRevisions;
  const dataset = input.parseSource
    ? buildAtlasOntahiDatasetFromSource(
        await input.parseSource({ records, sourceRevisions }),
        records,
        evidenceObservation.pullRequests,
        sourceRevisions,
      )
    : buildAtlasOntahiDataset(records, evidenceObservation.pullRequests, sourceRevisions);
  const snapshot = JSON.parse(
    dataset.ProjectionRevision[0]?.snapshotJson ?? '{}',
  ) as PlanWorkstreamSnapshot;
  const sourceRevisionSetHash = createHash('sha256')
    .update(
      observation.sourceRevisions
        .map(revision => revision.id)
        .sort((left, right) => left.localeCompare(right))
        .join('\0'),
    )
    .digest('hex');

  return {
    observedAt: observation.observedAt,
    snapshot,
    sourceRevisionSetHash,
    sourceRevisions: observation.sourceRevisions,
  };
};
