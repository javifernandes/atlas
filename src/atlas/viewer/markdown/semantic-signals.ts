import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { parseMarkdownDocument } from './markdown-document';

type SemanticSignalKind = 'decision' | 'evidence' | 'future' | 'question' | 'tension';

export type SemanticSignal = {
  body: string;
  id: string;
  kind: SemanticSignalKind;
  possible?: string;
  sourceNodeId: string;
  targetSemanticId: string;
};

const semanticSignalKindPattern = /^(FUTURE|TENSION|QUESTION|DECISION|EVIDENCE)$/i;

const normalizeSemanticSignalKind = (value: string): SemanticSignalKind =>
  value.toLowerCase() as SemanticSignalKind;

export const semanticSignalLabel = (kind: SemanticSignalKind) => {
  switch (kind) {
    case 'decision':
      return 'Decision';
    case 'evidence':
      return 'Evidence';
    case 'future':
      return 'Future';
    case 'question':
      return 'Question';
    case 'tension':
      return 'Tension';
  }
};

export const semanticSignalClassName = (kind: SemanticSignalKind) => {
  switch (kind) {
    case 'decision':
      return 'border-emerald-300/35 bg-emerald-300/10 text-emerald-200';
    case 'evidence':
      return 'border-indigo-300/35 bg-indigo-300/10 text-indigo-200';
    case 'future':
      return 'border-sky-300/35 bg-sky-300/10 text-sky-200';
    case 'question':
      return 'border-violet-300/35 bg-violet-300/10 text-violet-200';
    case 'tension':
      return 'border-amber-300/35 bg-amber-300/10 text-amber-200';
  }
};

const extractAtlasReferenceIds = (text: string) => {
  const ids = new Set<string>();

  for (const match of text.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)) {
    const id = match[1]?.trim();

    if (id) {
      ids.add(id.replace(/^atlas:/, ''));
    }
  }

  for (const match of text.matchAll(/\batlas:([A-Za-z0-9._-]+)/g)) {
    const id = match[1]?.trim();

    if (id) {
      ids.add(id);
    }
  }

  return [...ids];
};

const parseSemanticSignalQuote = (
  sourceNode: PlanWorkstreamNode,
  quoteLines: string[],
  blockIndex: number,
): SemanticSignal[] => {
  const marker = quoteLines[0]?.trim().match(/^\[!(.+)\]$/);
  const kind = marker?.[1]?.match(semanticSignalKindPattern)?.[1];

  if (!kind) {
    return [];
  }

  const targetLines = quoteLines.filter(line => /^targets?:/i.test(line.trim()));
  const targetSemanticIds = targetLines.flatMap(extractAtlasReferenceIds);

  if (targetSemanticIds.length === 0) {
    return [];
  }

  const possibleLines: string[] = [];
  const bodyLines: string[] = [];

  for (const line of quoteLines.slice(1)) {
    const trimmed = line.trim();

    if (!trimmed || /^targets?:/i.test(trimmed)) {
      continue;
    }

    const possible = trimmed.match(/^possible:\s*(.+)$/i);

    if (possible?.[1]) {
      possibleLines.push(possible[1].trim());
      continue;
    }

    bodyLines.push(trimmed);
  }

  const normalizedKind = normalizeSemanticSignalKind(kind);
  const body = bodyLines.join(' ').trim();
  const possible = possibleLines.join(' ').trim() || undefined;

  return [...new Set(targetSemanticIds)].map(targetSemanticId => ({
    body,
    id: `${sourceNode.id}:${normalizedKind}:${targetSemanticId}:${blockIndex}`,
    kind: normalizedKind,
    possible,
    sourceNodeId: sourceNode.id,
    targetSemanticId,
  }));
};

export const extractSemanticSignals = (sourceNode: PlanWorkstreamNode) => {
  if (!sourceNode.markdown) {
    return [];
  }

  const lines = parseMarkdownDocument(sourceNode).body.split('\n');
  const signals: SemanticSignal[] = [];
  let index = 0;
  let blockIndex = 0;

  while (index < lines.length) {
    const trimmed = (lines[index] ?? '').trim();

    if (!/^>\s?/.test(trimmed)) {
      index += 1;
      continue;
    }

    const quoteLines: string[] = [];

    while (index < lines.length && /^>\s?/.test((lines[index] ?? '').trim())) {
      quoteLines.push((lines[index] ?? '').trim().replace(/^>\s?/, ''));
      index += 1;
    }

    signals.push(...parseSemanticSignalQuote(sourceNode, quoteLines, blockIndex));
    blockIndex += 1;
  }

  return signals;
};
