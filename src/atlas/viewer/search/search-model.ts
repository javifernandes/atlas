import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { normalizeSearchValue } from '../explorer-presentation';
import { getPlanDisplayId, getPlanDisplayKey } from '../plan-title';

const searchMatchLimit = 12;

const getSearchWords = (value: string) =>
  normalizeSearchValue(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const getSearchAcronym = (value: string) =>
  getSearchWords(value)
    .map(word => word[0])
    .join('');

const getPlanNumber = (node: PlanWorkstreamNode) => {
  return getPlanDisplayKey(node)?.toLowerCase() ?? null;
};

const getPlanNumberAliases = (planNumber: string) => {
  const aliases = new Set([planNumber]);
  const withoutLeadingZeroes = planNumber.replace(/^0+(?=\d)/, '');

  if (withoutLeadingZeroes) {
    aliases.add(withoutLeadingZeroes);
  }

  return [...aliases];
};

const getPlanSearchTokens = (node: PlanWorkstreamNode) => {
  if (node.kind !== 'plan') {
    return [];
  }

  const planNumber = getPlanNumber(node);

  if (!planNumber) {
    return [];
  }

  const localAliases = getPlanNumberAliases(planNumber).flatMap(alias => [
    alias,
    `#${alias}`,
    `p${alias}`,
    `plan ${alias}`,
    `plan-${alias}`,
    `plan:${alias}`,
  ]);
  const displayId = getPlanDisplayId(node)?.toLowerCase();

  return displayId
    ? [...localAliases, displayId, `#${displayId}`, `plan ${displayId}`, `plan:${displayId}`]
    : localAliases;
};

const searchAcronymStopWords = new Set([
  'a',
  'an',
  'and',
  'by',
  'for',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

const getTitleAcronymAliases = (node: PlanWorkstreamNode) => {
  const words = normalizeSearchValue(node.shortTitle || node.title)
    .split(/[^a-z0-9]+/)
    .filter(word => word && !searchAcronymStopWords.has(word));
  const aliases = new Set<string>();

  for (let start = 0; start < words.length; start += 1) {
    const acronym = words
      .slice(start)
      .map(word => word[0])
      .join('');

    if (acronym.length >= 3) aliases.add(acronym);
  }

  return [...aliases];
};

const getSearchText = (node: PlanWorkstreamNode) =>
  normalizeSearchValue(
    [
      node.title,
      node.shortTitle,
      node.status,
      node.path,
      node.semanticId,
      node.area,
      node.codename,
      node.territory,
      node.workstream,
      node.summary,
      ...node.sections,
      ...(node.exemplars ?? []),
      ...getPlanSearchTokens(node),
      ...getTitleAcronymAliases(node),
    ]
      .filter(Boolean)
      .join(' '),
  );

const getSearchMatchRank = (node: PlanWorkstreamNode, query: string): number | null => {
  const title = normalizeSearchValue(node.shortTitle || node.title).trim();
  const fullTitle = normalizeSearchValue(node.title).trim();
  const terms = query.split(/\s+/).filter(Boolean);
  const titleTerms = new Set(title.split(/\s+/).filter(Boolean));
  const isShortQuery = terms.length === 1 && query.length <= 2;

  if (title === query || fullTitle === query) return 0;

  if (node.kind === 'plan' && getPlanNumber(node) && getPlanSearchTokens(node).includes(query)) {
    return 0;
  }

  if (
    getTitleAcronymAliases(node).includes(query) ||
    getSearchAcronym(title) === query ||
    getSearchAcronym(fullTitle) === query
  )
    return 1;
  if (title.startsWith(query) || fullTitle.startsWith(query)) return 1;

  // One- and two-character searches are too weak for fuzzy matching against paths,
  // summaries, and arbitrary title substrings. At that length we only accept an
  // exact title, a title prefix, an exact acronym, or a plan-number alias.
  if (isShortQuery) return null;

  if (title.includes(query) || fullTitle.includes(query)) return 2;
  if (terms.every(term => titleTerms.has(term))) return 3;
  if (terms.every(term => title.includes(term) || fullTitle.includes(term))) return 4;
  if (terms.every(term => getSearchText(node).includes(term))) return 5;

  return null;
};

export const getSearchMatches = (nodes: PlanWorkstreamNode[], query: string) => {
  const normalizedQuery = normalizeSearchValue(query).trim();
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);

  if (terms.length === 0) {
    return [];
  }

  return nodes
    .flatMap((node, index) => {
      const rank = getSearchMatchRank(node, normalizedQuery);

      return rank === null ? [] : [{ index, node, rank }];
    })
    .filter(match => match.node.kind !== 'root')
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.node.shortTitle.length - right.node.shortTitle.length ||
        left.node.shortTitle.localeCompare(right.node.shortTitle) ||
        left.index - right.index,
    )
    .map(match => match.node)
    .slice(0, searchMatchLimit);
};

export const getSearchSourceParts = (node: PlanWorkstreamNode) => {
  const source = node.path ?? node.semanticId;

  if (!source) {
    return null;
  }

  const schemeMatch = source.match(/^([a-z][a-z\d+.-]*:\/\/)(.*)$/i);

  return {
    location: schemeMatch?.[2] ?? source,
    scheme: schemeMatch?.[1]?.replace('://', '') ?? null,
    source,
  };
};
