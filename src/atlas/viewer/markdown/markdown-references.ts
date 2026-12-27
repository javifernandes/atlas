import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';

export type MarkdownRenderContext = {
  nodesById: Map<string, PlanWorkstreamNode>;
  nodesByPath: Map<string, PlanWorkstreamNode>;
  nodesBySemanticId: Map<string, PlanWorkstreamNode>;
  onOpenFull: (nodeId: string) => void;
  renderedInferredTargetIds?: Set<string>;
  sourceNode: PlanWorkstreamNode;
  workspaceSlug?: string;
};

const normalizeMarkdownPath = (value: string) => {
  const parts: string[] = [];

  for (const part of value.replaceAll('\\', '/').split('/')) {
    if (!part || part === '.') {
      continue;
    }

    if (part === '..') {
      parts.pop();
      continue;
    }

    parts.push(part);
  }

  return parts.join('/');
};

export const resolveMarkdownLinkNode = (
  sourceNode: PlanWorkstreamNode,
  href: string,
  nodesByPath: Map<string, PlanWorkstreamNode>,
  nodesBySemanticId: Map<string, PlanWorkstreamNode>,
) => {
  const cleanHref = href.split('#')[0]?.trim();

  if (!cleanHref || /^https?:\/\//.test(cleanHref)) {
    return null;
  }

  if (cleanHref.startsWith('atlas:')) {
    return nodesBySemanticId.get(cleanHref.slice('atlas:'.length)) ?? null;
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(cleanHref)) {
    return nodesByPath.get(cleanHref) ?? null;
  }

  if (!cleanHref.endsWith('.md')) {
    return null;
  }

  const sourceDirectory =
    (sourceNode.sourceFilePath ?? sourceNode.path)?.split('/').slice(0, -1).join('/') ?? '';
  const targetPath = normalizeMarkdownPath(
    cleanHref.startsWith('/') ? cleanHref.slice(1) : `${sourceDirectory}/${cleanHref}`,
  );

  return nodesByPath.get(targetPath) ?? null;
};

export const resolveAtlasReferenceNode = (
  reference: string,
  nodesBySemanticId: Map<string, PlanWorkstreamNode>,
) => {
  const cleanReference = reference.replace(/^atlas:/, '').trim();

  return cleanReference ? (nodesBySemanticId.get(cleanReference) ?? null) : null;
};

export const labelFromAtlasReference = (reference: string) =>
  (() => {
    const parts = reference.replace(/^atlas:/, '').split('.');
    const lastPart = parts[parts.length - 1];

    return lastPart
      ? lastPart
          .split('-')
          .map(part => part.charAt(0).toUpperCase() + part.slice(1))
          .join(' ')
      : reference;
  })();
