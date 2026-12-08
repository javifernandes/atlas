import { useEffect, useRef, useState } from 'react';

import type { NodeContentState } from '../detail/detail-content-state';

export const useNodeContent = (
  fullNodeId: string | null,
  fullNodeHasInlineMarkdown: boolean,
  workspaceSlug: string | undefined,
  projectionRevision: string,
) => {
  const fullNodeContentKey = JSON.stringify([workspaceSlug, projectionRevision, fullNodeId]);
  const [nodeContentByKey, setNodeContentByKey] = useState<Map<string, NodeContentState>>(
    () => new Map(),
  );
  const requestedNodeContentKeysRef = useRef(new Set<string>());

  useEffect(() => {
    if (
      !fullNodeId ||
      fullNodeHasInlineMarkdown ||
      requestedNodeContentKeysRef.current.has(fullNodeContentKey)
    ) {
      return;
    }

    const requestedKeys = requestedNodeContentKeysRef.current;
    requestedKeys.add(fullNodeContentKey);
    const controller = new AbortController();
    let completed = false;
    const setContent = (content: NodeContentState) => {
      setNodeContentByKey(current => new Map(current).set(fullNodeContentKey, content));
    };
    setContent({ status: 'loading' });

    const contentSearchParams = new URLSearchParams({ nodeId: fullNodeId });
    if (workspaceSlug) contentSearchParams.set('workspace', workspaceSlug);

    void fetch(`/api/node-content?${contentSearchParams.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response): Promise<NodeContentState> => {
        if (response.status === 401) return { status: 'session-expired' };
        if (!response.ok) {
          throw new Error(`Atlas node content request failed with ${response.status}.`);
        }

        const { markdown } = (await response.json()) as { markdown: string };
        return { status: 'loaded', markdown };
      })
      .then(
        content => {
          if (controller.signal.aborted) return;
          completed = true;
          setContent(content);
        },
        () => {
          if (controller.signal.aborted) return;
          completed = true;
          setContent({ status: 'error' });
        },
      );

    return () => {
      controller.abort();
      if (!completed) requestedKeys.delete(fullNodeContentKey);
    };
  }, [fullNodeId, fullNodeHasInlineMarkdown, fullNodeContentKey, workspaceSlug]);

  return nodeContentByKey.get(fullNodeContentKey);
};
