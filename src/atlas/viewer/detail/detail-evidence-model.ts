import type {
  PlanWorkstreamEvidence,
  PlanWorkstreamNode,
  PlanWorkstreamRelease,
} from '../../model/snapshot';
import { getPlanDisplayId } from '../plan-title';

export const getDetailReleases = (
  nodeId: string,
  evolutionEntries: Array<{ node: PlanWorkstreamNode }>,
  releases: PlanWorkstreamRelease[],
) => {
  const targetNodeIds = new Set([nodeId, ...evolutionEntries.map(entry => entry.node.id)]);

  return releases.flatMap(release => {
    const componentVersions = release.componentVersions.filter(componentVersion =>
      componentVersion.bindings.some(binding => targetNodeIds.has(binding.targetNodeId)),
    );

    return componentVersions.length > 0 ? [{ ...release, componentVersions }] : [];
  });
};

export const getDetailEvidence = (
  nodeId: string,
  evolutionEntries: Array<{ node: PlanWorkstreamNode }>,
  evidence: PlanWorkstreamEvidence[],
) => {
  const planById = new Map(
    evolutionEntries
      .filter(entry => entry.node.kind === 'plan')
      .map(entry => [entry.node.id, entry.node] as const),
  );
  const pullRequestKey = (binding: PlanWorkstreamEvidence) =>
    `${binding.pullRequest.repositoryFullName.toLowerCase()}#${binding.pullRequest.number}`;
  const evidenceByPullRequest = new Map<string, PlanWorkstreamEvidence>();
  const viaPlanLabelByEvidenceId = new Map<string, string>();

  for (const binding of evidence.filter(binding => binding.targetNodeId === nodeId)) {
    evidenceByPullRequest.set(pullRequestKey(binding), binding);
  }

  for (const binding of evidence) {
    const plan = planById.get(binding.targetNodeId);
    const key = pullRequestKey(binding);

    if (!plan || evidenceByPullRequest.has(key)) continue;

    evidenceByPullRequest.set(key, binding);
    viaPlanLabelByEvidenceId.set(
      binding.id,
      getPlanDisplayId(plan) ?? plan.shortTitle,
    );
  }

  return {
    evidence: [...evidenceByPullRequest.values()],
    viaPlanLabelByEvidenceId,
  };
};
