import {
  createInMemoryDataGraphStorage,
  type ReplicatedCollectionStorageCapability,
} from '@ontahi/core';
import { createReplicatedEntitySourceRunner } from '@ontahi/core/runtime/server';

import type { AtlasMergedPullRequestInput } from '../domain/atlas-application';
import { PullRequest } from '../domain/entities/evidence-entities';
import type { AtlasReconciliationStageObserver } from '../persistence/reconciliation-observability';
import {
  listAtlasGitHubEvidenceSources,
  pullRequestsFromAcceptedEvidence,
  type AtlasGitHubEvidenceSource,
  type AtlasPullRequestEvidenceReplicaStore,
} from './pull-request-evidence';

export const loadAtlasPullRequestEvidenceObservation = async (input: {
  fetcher?: typeof fetch;
  mergedPullRequest?: AtlasMergedPullRequestInput;
  activeStorage?: ReplicatedCollectionStorageCapability;
  replicaStore?: AtlasPullRequestEvidenceReplicaStore;
  reconciliationObserver?: AtlasReconciliationStageObserver;
  repoRoot: string;
  sources?: AtlasGitHubEvidenceSource[];
}) => {
  const sources = input.sources ?? listAtlasGitHubEvidenceSources(input.repoRoot);
  const activeStorage = input.activeStorage ?? createInMemoryDataGraphStorage({ dataset: {} });
  const observeSource = async (source: AtlasGitHubEvidenceSource) => {
    const startedAt = performance.now();
    let githubFetchMs = 0;
    let fetchedPageCount = 0;
    let observationMode: string | null = null;
    let crossedAcceptedFrontier = false;
    const runner = createReplicatedEntitySourceRunner(PullRequest, {
      source,
      fetcher: input.fetcher,
      mergedPullRequest: input.mergedPullRequest,
      requireComplete: Boolean(input.activeStorage || input.replicaStore),
      onFetch: metrics => {
        githubFetchMs = metrics.durationMs;
        fetchedPageCount = metrics.fetchedPageCount;
        observationMode = metrics.mode;
        crossedAcceptedFrontier = metrics.crossedAcceptedFrontier;
      },
    }, { activeStorage, storage: input.replicaStore });
    const result = await runner.run();
    if (result.status !== 'accepted' || !result.snapshot || !result.metrics) {
      throw new Error(result.diagnostics.map(({ message }) => message).join('; ') ||
        'GitHub evidence replica acceptance failed.');
    }

    return {
      githubFetchMs,
      fetchedPageCount,
      observationMode,
      crossedAcceptedFrontier,
      replicaAcceptanceMs: performance.now() - startedAt - githubFetchMs,
      changedPullRequestCount: result.metrics.changed,
      fetchedPullRequestCount: result.metrics.fetched,
      acceptedCollection: { sourceId: source.sourceId, snapshot: result.snapshot },
      reusedPullRequestCount: result.metrics.reused,
    };
  };
  const results = await Promise.allSettled(sources.map(source => {
    const run = () => observeSource(source);
    return input.reconciliationObserver?.measure('observe-github-repository', run, value => ({
      githubRepository: source.repositoryFullName,
      observationMode: value.observationMode,
      crossedAcceptedFrontier: value.crossedAcceptedFrontier,
      fetchedPageCount: value.fetchedPageCount,
      fetchedPullRequestCount: value.fetchedPullRequestCount,
      changedPullRequestCount: value.changedPullRequestCount,
      reusedPullRequestCount: value.reusedPullRequestCount,
      githubFetchMs: value.githubFetchMs,
      replicaAcceptanceMs: value.replicaAcceptanceMs,
    })) ?? run();
  }));

  const failures = results.flatMap((result, index) =>
    result.status === 'rejected'
      ? [
          {
            repositoryFullName: sources[index]?.repositoryFullName ?? 'unknown source',
            sourceId: sources[index]?.sourceId ?? 'unknown',
            message: result.reason instanceof Error ? result.reason.message : String(result.reason),
          },
        ]
      : [],
  );
  const successfulSources = results.flatMap((result, index) =>
    result.status === 'fulfilled' && sources[index] ? [sources[index]] : [],
  );
  const acceptedCollections = results.flatMap(result =>
    result.status === 'fulfilled' ? [result.value.acceptedCollection] : [],
  );
  const pullRequests = pullRequestsFromAcceptedEvidence(acceptedCollections);
  const fetchedPullRequestCount = results.reduce(
    (count, result) => count + (result.status === 'fulfilled' ? result.value.fetchedPullRequestCount : 0),
    0,
  );
  const changedPullRequestCount = results.reduce(
    (count, result) => count + (result.status === 'fulfilled' ? result.value.changedPullRequestCount : 0),
    0,
  );
  const reusedPullRequestCount = results.reduce(
    (count, result) => count + (result.status === 'fulfilled' ? result.value.reusedPullRequestCount : 0),
    0,
  );

  return {
    acceptedCollections,
    changedPullRequestCount,
    failures,
    fetchedPullRequestCount,
    mergeEvidenceHandled: successfulSources.some(
      source => source.repositoryFullName.toLowerCase() === input.mergedPullRequest?.repositoryFullName.toLowerCase(),
    ),
    githubFetchMs: results.reduce(
      (total, result) => total + (result.status === 'fulfilled' ? result.value.githubFetchMs : 0), 0,
    ),
    pullRequests,
    reusedPullRequestCount,
    replicaAcceptanceMs: results.reduce(
      (total, result) => total + (result.status === 'fulfilled' ? result.value.replicaAcceptanceMs : 0), 0,
    ),
    successfulSources,
  };
};

export const loadAtlasPullRequestEvidence = async (input: {
  fetcher?: typeof fetch;
  repoRoot: string;
  strict?: boolean;
}) => {
  const observation = await loadAtlasPullRequestEvidenceObservation(input);

  if (input.strict && observation.failures.length > 0) {
    throw new Error(
      `Atlas PR evidence reconciliation failed (${observation.failures
        .map(failure => `${failure.repositoryFullName}: ${failure.message}`)
        .join('; ')}).`,
    );
  }

  for (const failure of observation.failures) {
    process.stderr.write(
      `Failed to load Atlas PR evidence from ${failure.repositoryFullName}: ${failure.message}\n`,
    );
  }

  return observation.pullRequests;
};
