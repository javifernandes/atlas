import path from 'node:path';

import type { ParsedAtlasItem, ParsedAtlasSource, ParsedPlan } from '../markdown/build-snapshot';
import type { AtlasObservedPullRequest } from '../github/pull-request-evidence';

export const resolvePlanTarget = (
  reference: string,
  sourceId: string,
  planByPath: Map<string, ParsedPlan>,
) => {
  const cleanReference = reference.trim().replace(/^`|`$/g, '');
  const sourceRelativePlan = cleanReference.startsWith('plans/')
    ? `${sourceId}://plans/${path.posix.basename(cleanReference, '.md')}`
    : !cleanReference.includes('://') && /^\d+[a-z]?(?:-|$)/i.test(cleanReference)
      ? `${sourceId}://plans/${cleanReference.replace(/\.md$/, '')}`
      : null;
  const planBySourceKey = [...planByPath.values()].find(
    plan => plan.sourceId === sourceId && plan.key.toLowerCase() === cleanReference.toLowerCase(),
  );

  return planByPath.get(cleanReference) ??
    (sourceRelativePlan ? planByPath.get(sourceRelativePlan) : undefined) ??
    planBySourceKey;
};

export const resolveItemTarget = (
  reference: string,
  itemByReference: Map<string, ParsedAtlasItem>,
) => itemByReference.get(reference.trim().replace(/^`|`$/g, ''));

export const resolvePullRequestEvidence = (
  source: ParsedAtlasSource,
  observedPullRequests: AtlasObservedPullRequest[],
) => {
  const planByPath = new Map(source.plans.map(plan => [plan.path, plan]));
  const itemByReference = new Map(
    source.items.flatMap(item => [
      [item.id, item] as const,
      [item.path, item] as const,
    ]),
  );
  const bindings = [
    ...new Map(
      observedPullRequests
        .flatMap(pullRequest =>
          pullRequest.directives.flatMap(directive => {
            const plan = resolvePlanTarget(directive.target, pullRequest.sourceId, planByPath);
            const item = resolveItemTarget(directive.target, itemByReference);
            const target = plan
              ? { nodeId: plan.id, kind: 'plan' as const }
              : item
                ? { nodeId: item.nodeId, kind: 'item' as const }
                : null;

            if (!target) {
              return [];
            }

            const id = `${pullRequest.id}->${target.nodeId}:${directive.kind}`;

            return [
              {
                id,
                pullRequestId: pullRequest.id,
                itemId: target.kind === 'item' ? target.nodeId : null,
                planId: target.kind === 'plan' ? target.nodeId : null,
                targetNodeId: target.nodeId,
                targetKind: target.kind,
                kind: directive.kind,
                provenance: 'explicit' as const,
              },
            ];
          }),
        )
        .map(binding => [binding.id, binding] as const),
    ).values(),
  ];
  const linkedPullRequestIds = new Set(bindings.map(binding => binding.pullRequestId));

  return {
    bindings,
    pullRequests: observedPullRequests.filter(pullRequest =>
      linkedPullRequestIds.has(pullRequest.id),
    ),
  };
};

export type ResolvedPullRequestEvidence = ReturnType<typeof resolvePullRequestEvidence>;
