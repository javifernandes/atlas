import { useMemo } from 'react';

import type { PlanWorkstreamNode, PlanWorkstreamSnapshot } from '../../model/snapshot';
import { extractSemanticSignals, type SemanticSignal } from '../markdown/semantic-signals';

export const useExplorerReferences = (snapshot: PlanWorkstreamSnapshot) => {
  const referenceNodes = useMemo(() => {
    const nodesByReferenceId = new Map<string, PlanWorkstreamNode>();

    for (const node of [...(snapshot.documents ?? []), ...snapshot.nodes]) {
      nodesByReferenceId.set(node.id, node);
    }

    return [...nodesByReferenceId.values()];
  }, [snapshot.documents, snapshot.nodes]);
  const nodesById = useMemo(
    () => new Map(referenceNodes.map(node => [node.id, node])),
    [referenceNodes],
  );
  const nodesByPath = useMemo(() => {
    const nodes = new Map<string, PlanWorkstreamNode>();

    for (const node of referenceNodes) {
      if (node.path) {
        nodes.set(node.path, node);
      }

      if (node.sourceFilePath) {
        nodes.set(node.sourceFilePath, node);
      }

    }

    return nodes;
  }, [referenceNodes]);
  const nodesBySemanticId = useMemo(
    () =>
      new Map(
        referenceNodes
          .filter(node => node.semanticId)
          .map(node => [node.semanticId as string, node] as const),
      ),
    [referenceNodes],
  );
  const semanticSignalsByTargetId = useMemo(() => {
    const signalsByTargetId = new Map<string, SemanticSignal[]>();

    for (const sourceNode of referenceNodes) {
      for (const signal of extractSemanticSignals(sourceNode)) {
        const existingSignals = signalsByTargetId.get(signal.targetSemanticId) ?? [];
        signalsByTargetId.set(signal.targetSemanticId, [...existingSignals, signal]);
      }
    }

    return signalsByTargetId;
  }, [referenceNodes]);

  return { referenceNodes, nodesById, nodesByPath, nodesBySemanticId, semanticSignalsByTargetId };
};
