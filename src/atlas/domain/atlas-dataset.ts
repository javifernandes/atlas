import { createHash } from 'node:crypto';


import {
  buildPlanWorkstreamSnapshotFromParsedSource,
  parseAtlasSourceRecords,
  type ParsedAtlasSource,
} from '../markdown/build-snapshot';
import type { AtlasObservedPullRequest } from '../github/pull-request-evidence';
import type { NormalizedAtlasSourceRecord } from '../sources/normalized-source';
import {
  isAtlasItemMarkdownPath,
  isAtlasPackageManifestPath,
  type AtlasLoadedSourceRevision,
} from '../sources/markdown-source';
import { deriveWorkspaceContributors } from '../workspace/workspace-contributors';
import { projectAtlasTopology } from './atlas-topology';

import { createReplicatedVersionedMaterializerRunner, type ReplicatedVersionedModelSnapshot } from '@ontahi/core';
import { readReplicatedEntityDependencies } from '@ontahi/core/runtime/server';
import type { AtlasAcceptedPullRequestEvidence } from '../github/pull-request-evidence';
import type { AtlasObservedRelease } from '../github/release-evidence';
import { AtlasItem, AtlasPlan, EvidenceBinding, PullRequest } from './entities';
import { resolvePlanTarget, resolveItemTarget, resolvePullRequestEvidence, type ResolvedPullRequestEvidence } from './atlas-evidence-resolution';

export const ATLAS_PULL_REQUEST_EVIDENCE_MATERIALIZER_ID = 'atlas:pull-request-evidence';
const pullRequestEvidenceMaterializerVersion = '1';

export type AtlasPullRequestEvidenceCheckpoint = ReplicatedVersionedModelSnapshot<{
  bindings: ResolvedPullRequestEvidence['bindings'];
  signatures: [string, string][];
  targets: string;
  uniquePullRequests: boolean;
}>;

export const createAtlasPullRequestEvidenceMaterializer = (
  initial?: AtlasPullRequestEvidenceCheckpoint,
) => {
  let checkpoint =
    initial?.acceptance.derivationId === ATLAS_PULL_REQUEST_EVIDENCE_MATERIALIZER_ID &&
    initial.acceptance.materializerVersion === pullRequestEvidenceMaterializerVersion
      ? initial
      : undefined;

  return async (
    source: ParsedAtlasSource,
    pullRequests: AtlasObservedPullRequest[],
    acceptedCollections: readonly AtlasAcceptedPullRequestEvidence[],
  ) => {
    // GitHub can revise a record at the inclusive timestamp boundary.
    const pullRequestInput = {
      collections: acceptedCollections.map(({ sourceId, snapshot }) => [sourceId, snapshot.frontier]),
      pullRequests,
    };
    const dependencies = readReplicatedEntityDependencies(
      EvidenceBinding,
      new Map<string, unknown>([
        [PullRequest.name, pullRequestInput],
        [AtlasItem.name, source.items.map(({ id, path, nodeId }) => [id, path, nodeId])],
        [AtlasPlan.name, source.plans.map(({ id, path, sourceId, key }) => [id, path, sourceId, key])],
      ]),
    );
    const targets = createHash('sha256')
      .update(JSON.stringify(dependencies.filter(([name]) => name !== PullRequest.name)))
      .digest('hex');
    const frontier = createHash('sha256').update(JSON.stringify(dependencies)).digest('hex');
    const previous = checkpoint;

    if (previous?.acceptance.sourceFrontier === frontier) {
      const linkedIds = new Set(previous.state.bindings.map(binding => binding.pullRequestId));
      return {
        evidence: {
          bindings: previous.state.bindings,
          pullRequests: pullRequests.filter(({ id }) => linkedIds.has(id)),
        },
        checkpoint: previous,
        mode: 'reused' as const,
        derivedPullRequestCount: 0,
      };
    }

    const signatures = new Map(
      pullRequests.map(({ id, sourceId, directives }) => [id, JSON.stringify([sourceId, directives])]),
    );
    const uniquePullRequests = signatures.size === pullRequests.length;
    const incremental =
      previous?.state.targets === targets && previous.state.uniquePullRequests && uniquePullRequests
        ? previous
        : undefined;
    const previousSignatures = new Map(incremental?.state.signatures);
    const changedPullRequests = incremental
      ? pullRequests.filter(({ id }) => previousSignatures.get(id) !== signatures.get(id))
      : pullRequests;

    const runner = createReplicatedVersionedMaterializerRunner<
      { source: ParsedAtlasSource; pullRequests: AtlasObservedPullRequest[] },
      string[],
      ResolvedPullRequestEvidence
    >(
      {
        id: ATLAS_PULL_REQUEST_EVIDENCE_MATERIALIZER_ID,
        version: pullRequestEvidenceMaterializerVersion,
        affectedBy: outputs => ({ status: 'known', outputs }),
        derive: async (input, context) => {
          const affected = new Set(context.affectedOutputs ?? []);
          const state = resolvePullRequestEvidence(
            input.source,
            context.mode === 'incremental'
              ? input.pullRequests.filter(({ id }) => affected.has(id))
              : input.pullRequests,
          );
          if (context.mode === 'incremental') {
            const unchangedBindings = (context.previous?.state.bindings ?? []).filter(
              binding => !affected.has(binding.pullRequestId),
            );
            const bindingsByPullRequest = Map.groupBy(
              [...unchangedBindings, ...state.bindings],
              binding => binding.pullRequestId,
            );
            state.bindings = input.pullRequests.flatMap(
              ({ id }) => bindingsByPullRequest.get(id) ?? [],
            );
            state.pullRequests = input.pullRequests.filter(({ id }) => bindingsByPullRequest.has(id));
          }
          return {
            acceptedFrontier: context.sourceFrontier,
            state,
            artifacts: [],
            changes: [],
            dependencies: [],
            diagnostics: [],
          };
        },
      },
      incremental
        ? {
            initial: {
              snapshot: {
                acceptance: incremental.acceptance,
                state: { bindings: incremental.state.bindings, pullRequests: [] },
              },
              dependencies: [],
            },
          }
        : {},
    );
    const input = { source, pullRequests };
    const { result } = await runner.run(
      incremental
        ? {
            mode: 'incremental',
            input,
            delta: [
              ...changedPullRequests.map(({ id }) => id),
              ...[...previousSignatures.keys()].filter(id => !signatures.has(id)),
            ],
            baseSourceFrontier: incremental.acceptance.sourceFrontier,
            sourceFrontier: frontier,
          }
        : { mode: 'rebuild', input, sourceFrontier: frontier },
    );
    if (result.status !== 'accepted') {
      throw new Error(`Atlas pull request evidence materialization failed: ${result.reason}.`);
    }

    checkpoint = {
      acceptance: result.snapshot.acceptance,
      state: {
        bindings: result.snapshot.state.bindings,
        signatures: [...signatures],
        targets,
        uniquePullRequests,
      },
    };
    return {
      evidence: result.snapshot.state,
      checkpoint,
      mode: incremental ? 'incremental' as const : 'rebuilt' as const,
      derivedPullRequestCount: changedPullRequests.length,
    };
  };
};

const resolveReleaseEvidence = (
  source: ParsedAtlasSource,
  observedReleases: AtlasObservedRelease[],
  observedPullRequests: AtlasObservedPullRequest[],
  resolvedPullRequestEvidence: ReturnType<typeof resolvePullRequestEvidence>,
) => {
  const planByPath = new Map(source.plans.map(plan => [plan.path, plan]));
  const itemByReference = new Map(
    source.items.flatMap(item => [
      [item.id, item] as const,
      [item.path, item] as const,
    ]),
  );

  return observedReleases.flatMap(release => {
    const componentVersions = release.componentVersions.map(componentVersion => {
      const explicitBindings = componentVersion.directives.flatMap(directive => {
        const plan = resolvePlanTarget(directive.target, release.sourceId, planByPath);
        const item = resolveItemTarget(directive.target, itemByReference);
        const targetNodeId = plan?.id ?? item?.nodeId;

        return targetNodeId
          ? [
              {
                kind: directive.kind,
                provenance: 'explicit-release-note' as const,
                targetNodeId,
              },
            ]
          : [];
      });
      const includedPullRequests = observedPullRequests.filter(
        pullRequest =>
          pullRequest.mergeCommitSha &&
          componentVersion.commitShas.some(commitSha =>
            pullRequest.mergeCommitSha?.toLowerCase().startsWith(commitSha),
          ),
      );
      const includedPullRequestIds = new Set(
        includedPullRequests.map(pullRequest => pullRequest.id),
      );
      const pullRequestById = new Map(
        includedPullRequests.map(pullRequest => [pullRequest.id, pullRequest] as const),
      );
      const includedBindings = resolvedPullRequestEvidence.bindings.flatMap(binding => {
        const pullRequest = pullRequestById.get(binding.pullRequestId);

        return includedPullRequestIds.has(binding.pullRequestId) && pullRequest
          ? [
              {
                kind: binding.kind,
                provenance: 'included-pull-request' as const,
                pullRequest: {
                  number: pullRequest.number,
                  url: pullRequest.url,
                },
                targetNodeId: binding.targetNodeId,
              },
            ]
          : [];
      });
      const bindings = [
        ...new Map(
          [...explicitBindings, ...includedBindings].map(binding => [
            `${binding.provenance}:${binding.kind}:${binding.targetNodeId}`,
            binding,
          ]),
        ).values(),
      ];

      return {
        id: componentVersion.id,
        packageName: componentVersion.packageName,
        version: componentVersion.version,
        notes: componentVersion.notes,
        bindings,
      };
    });

    return componentVersions.some(componentVersion => componentVersion.bindings.length > 0)
      ? [
          {
            componentVersions,
            id: release.id,
            name: release.name,
            prerelease: release.prerelease,
            publishedAt: release.publishedAt,
            repositoryFullName: release.repositoryFullName,
            tagName: release.tagName,
            url: release.url,
          },
        ]
      : [];
  });
};

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

const sourceIdForRecord = (record: NormalizedAtlasSourceRecord) =>
  record.sourceId ?? 'atlas';

const buildInMemorySourceRevisions = (records: NormalizedAtlasSourceRecord[]) => {
  const recordsBySource = new Map<string, NormalizedAtlasSourceRecord[]>();

  for (const record of records) {
    const sourceId = sourceIdForRecord(record);
    recordsBySource.set(sourceId, [...(recordsBySource.get(sourceId) ?? []), record]);
  }

  return [...recordsBySource].map(([sourceId, sourceRecords]) => {
    const revision = sha256(
      sourceRecords
        .sort((left, right) => left.canonicalPath.localeCompare(right.canonicalPath))
        .map(record => `${record.canonicalPath}\0${record.content}`)
        .join('\0'),
    );

    return {
      id: `${sourceId}:markdown:${revision}`,
      sourceId,
      repository: null,
      authority: 'markdown' as const,
      revision,
      revisionKind: 'content-sha256' as const,
      observedAt: '1970-01-01T00:00:00.000Z',
    };
  });
};

const sourceRecordKind = (record: NormalizedAtlasSourceRecord) =>
  isAtlasItemMarkdownPath(record.sourcePath) || isAtlasPackageManifestPath(record.sourcePath)
    ? ('item' as const)
    : record.sourcePath.startsWith('plans/')
      ? ('plan' as const)
      : ('other' as const);

export const buildAtlasOntahiDatasetFromSource = (
  { items, plans }: ParsedAtlasSource,
  records: NormalizedAtlasSourceRecord[],
  observedPullRequests: AtlasObservedPullRequest[] = [],
  loadedSourceRevisions?: AtlasLoadedSourceRevision[],
  observedReleases: AtlasObservedRelease[] = [],
  measure: <T>(stage: string, run: () => T) => T = (_stage, run) => run(),
  materializedEvidence?: ResolvedPullRequestEvidence,
) => {
  const planByPath = new Map(plans.map(plan => [plan.path, plan]));
  const itemBySemanticId = new Map(items.map(item => [item.id, item]));
  const resolvedEvidence =
    materializedEvidence ??
    measure('resolve-pull-request-evidence', () =>
      resolvePullRequestEvidence({ items, plans }, observedPullRequests),
    );
  const releases = measure('resolve-release-evidence', () =>
    resolveReleaseEvidence({ items, plans }, observedReleases, observedPullRequests, resolvedEvidence),
  );
  const sourceRevisions = loadedSourceRevisions ?? buildInMemorySourceRevisions(records);
  const sourceRevisionBySourceId = new Map(
    sourceRevisions.map(revision => [revision.sourceId, revision]),
  );
  const sourceRecords = records.map(record => {
    const sourceId = sourceIdForRecord(record);
    const sourceRevision = sourceRevisionBySourceId.get(sourceId);

    if (!sourceRevision) {
      throw new Error(`Atlas source ${sourceId} has no observed revision.`);
    }

    return {
      id: `source-record:${sourceId}:${record.sourcePath}`,
      canonicalPath: record.canonicalPath,
      sourceId,
      sourceRevisionId: sourceRevision.id,
      sourcePath: record.sourcePath,
      sourceFilePath: record.sourceFilePath ?? null,
      recordKind: sourceRecordKind(record),
      content: record.content,
      contentHash: sha256(record.content),
    };
  });
  const sourceRecordBySourcePath = new Map(
    sourceRecords.map(record => [`${record.sourceId}\0${record.sourcePath}`, record]),
  );
  const sourceMetadataFor = (sourcePath: string, sourceId: string | undefined) => {
    const normalizedSourceId = sourceId ?? 'atlas';
    const sourceRevision = sourceRevisionBySourceId.get(normalizedSourceId);
    const sourceRecord = sourceRecordBySourcePath.get(
      `${normalizedSourceId}\0${sourcePath}`,
    );

    if (!sourceRevision || !sourceRecord) {
      throw new Error(`Atlas record ${sourcePath} has incomplete source provenance.`);
    }

    return {
      sourceId: normalizedSourceId,
      sourceRevisionId: sourceRevision.id,
      sourceRecordId: sourceRecord.id,
    };
  };
  const snapshot = measure('build-projection-snapshot', () =>
    buildPlanWorkstreamSnapshotFromParsedSource({ items, plans }, measure),
  );
  const sourceRevisionSetHash = sha256(
    sourceRevisions
      .map(revision => revision.id)
      .sort((left, right) => left.localeCompare(right))
      .join('\0'),
  );
  const projectionRevisionId = `projection:in-memory:${sourceRevisionSetHash}`;
  const workspaceSources = sourceRevisions.map(revision => ({
    id: `workspace-source:${revision.sourceId}`,
    workspaceId: '00000000-0000-4000-8000-000000000137',
    sourceId: revision.sourceId,
    provider: revision.repository ? ('github' as const) : ('local' as const),
    providerInstallationId: null,
    repository: revision.repository ?? null,
    ref: revision.revisionKind === 'git' ? revision.revision : 'main',
    status: 'active' as const,
    contributorAccess: 'approval-required' as const,
    createdAt: revision.observedAt,
    updatedAt: revision.observedAt,
  }));

  const dataset = {
    AtlasUser: [],
    AtlasAuthAccount: [],
    AtlasExecutionStream: [],
    AtlasExecutionStreamActivity: [],
    AtlasExecutionStreamRoot: [],
    AtlasWorkspaceSource: workspaceSources,
    AtlasWorkspaceContributor: deriveWorkspaceContributors({
      sources: workspaceSources,
      pullRequests: observedPullRequests,
    }),
    AtlasWorkspaceSourceImport: [],
    AtlasWorkspaceProjectionRevision: [],
    AtlasWorkspaceModelConnection: [],
    AtlasSourceRevision: sourceRevisions,
    AtlasSourceRecord: sourceRecords,
    AtlasItem: items.map(item => ({
      id: item.nodeId,
      semanticId: item.id,
      title: item.title,
      kind: item.kind,
      status: item.status,
      parentId: item.parent ? `atlas:${item.parent}` : null,
      ...sourceMetadataFor(item.sourcePath, item.sourceId),
    })),
    AtlasPlan: plans.map(plan => ({
      id: plan.id,
      path: plan.path,
      title: plan.title,
      status: plan.status,
      parentPlanId: plan.parentPlanPath
        ? (planByPath.get(plan.parentPlanPath)?.id ?? null)
        : null,
      ...sourceMetadataFor(plan.sourcePath, plan.sourceId),
    })),
    AtlasShapingBinding: items.flatMap(item =>
      item.relatedPlans.flatMap(planPath => {
        const plan = planByPath.get(planPath);

        return plan
          ? [
              {
                id: `${item.nodeId}->${plan.id}:shaped-by`,
                itemId: item.nodeId,
                planId: plan.id,
                ...sourceMetadataFor(item.sourcePath, item.sourceId),
              },
            ]
          : [];
      }),
    ),
    AtlasSupportBinding: items.flatMap(item =>
      item.supports.flatMap(targetSemanticId => {
        const target = itemBySemanticId.get(targetSemanticId);

        return target && target.id !== item.id
          ? [
              {
                id: `${item.nodeId}->${target.nodeId}:supports`,
                sourceItemId: item.nodeId,
                targetItemId: target.nodeId,
                ...sourceMetadataFor(item.sourcePath, item.sourceId),
              },
            ]
          : [];
      }),
    ),
    AtlasTypeBinding: items.flatMap(item =>
      item.typeOf.flatMap(targetSemanticId => {
        const target = itemBySemanticId.get(targetSemanticId);

        return target && target.id !== item.id
          ? [
              {
                id: `${item.nodeId}->${target.nodeId}:type-of`,
                sourceItemId: item.nodeId,
                targetItemId: target.nodeId,
                ...sourceMetadataFor(item.sourcePath, item.sourceId),
              },
            ]
          : [];
      }),
    ),
    AtlasPlanRelationBinding: plans.flatMap(plan =>
      plan.relatedLinks.flatMap(link => {
        const target = planByPath.get(link.path);

        return target && target.id !== plan.id
          ? [
              {
                id: `${plan.id}->${target.id}:${link.kind}`,
                sourcePlanId: plan.id,
                targetPlanId: target.id,
                kind: link.kind,
                ...sourceMetadataFor(plan.sourcePath, plan.sourceId),
              },
            ]
          : [];
      }),
    ),
    PullRequest: PullRequest.replicated.source.project(resolvedEvidence.pullRequests),
    EvidenceBinding: EvidenceBinding.replicated.derive(resolvedEvidence),
    ProjectionRevision: [
      {
        id: projectionRevisionId,
        trigger: 'bootstrap',
        sourceRevisionSetHash,
        snapshotJson: JSON.stringify(snapshot),
        diagnosticsJson: '{}',
        startedAt: '1970-01-01T00:00:00.000Z',
        completedAt: '1970-01-01T00:00:00.000Z',
        status: 'completed' as const,
      },
    ],
    ProjectionSourceRevision: sourceRevisions.map(revision => ({
      id: `${projectionRevisionId}:${revision.id}`,
      projectionRevisionId,
      sourceRevisionId: revision.id,
      sourceId: revision.sourceId,
    })),
    ProjectionReconciliationLock: [],
    WebhookDelivery: [],
  };
  const pullRequestById = new Map(
    dataset.PullRequest.map(pullRequest => [pullRequest.id, pullRequest] as const),
  );
  const evidence = dataset.EvidenceBinding.flatMap(binding => {
    const pullRequest = pullRequestById.get(binding.pullRequestId);

    return pullRequest
      ? [
          {
            id: binding.id,
            kind: binding.kind,
            provenance: binding.provenance,
            targetNodeId: binding.targetNodeId,
            pullRequest: {
              authorAvatarUrl: pullRequest.authorAvatarUrl,
              authorLogin: pullRequest.authorLogin,
              mergeCommitSha: pullRequest.mergeCommitSha,
              mergedByAvatarUrl: pullRequest.mergedByAvatarUrl,
              mergedByLogin: pullRequest.mergedByLogin,
              mergedAt: pullRequest.mergedAt,
              number: pullRequest.number,
              repositoryFullName: pullRequest.repositoryFullName,
              title: pullRequest.title,
              url: pullRequest.url,
            },
          },
        ]
      : [];
  });
  dataset.ProjectionRevision[0]!.snapshotJson = measure('serialize-projection-snapshot', () => JSON.stringify({
    ...snapshot,
    edges: [
      ...projectAtlasTopology({
        items: dataset.AtlasItem,
        plans: dataset.AtlasPlan,
        shapingBindings: dataset.AtlasShapingBinding,
        supportBindings: dataset.AtlasSupportBinding,
        typeBindings: dataset.AtlasTypeBinding,
        planRelationBindings: dataset.AtlasPlanRelationBinding,
      }),
      ...snapshot.edges.filter(edge => edge.kind === 'advances'),
    ],
    evidence,
    releases,
  }));

  return dataset;
};

export const buildAtlasOntahiDataset = (
  records: NormalizedAtlasSourceRecord[],
  observedPullRequests: AtlasObservedPullRequest[] = [],
  loadedSourceRevisions?: AtlasLoadedSourceRevision[],
  observedReleases: AtlasObservedRelease[] = [],
) =>
  buildAtlasOntahiDatasetFromSource(
    parseAtlasSourceRecords(records),
    records,
    observedPullRequests,
    loadedSourceRevisions,
    observedReleases,
  );
