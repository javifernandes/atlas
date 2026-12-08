import fs from 'node:fs';
import path from 'node:path';

import {
  type AcceptedCollectionSnapshot,
  type ReplicatedCollectionStorage,
} from '@ontahi/core';

import type { ReplicatedEntityCollectionSource } from '@ontahi/core/runtime/server';

import { getAtlasGitHubRequestHeaders } from './installation-client';
import { githubRepositoryCacheTag, parseGitHubRepositoryName } from './repository';
import type { AtlasMergedPullRequestInput } from '../domain/atlas-application';
import { loadAtlasSourceDefinitions } from '../sources/markdown-source';

export type AtlasAcceptedPullRequestEvidence = {
  sourceId: string;
  snapshot: AcceptedCollectionSnapshot<AtlasObservedPullRequest, string | null>;
};

export type AtlasEvidenceBindingKind = 'implements' | 'shapes';

export type AtlasPullRequestDirective = {
  kind: AtlasEvidenceBindingKind;
  target: string;
};

export type AtlasObservedPullRequest = {
  authorAvatarUrl: string | null;
  authorProviderAccountId: string | null;
  authorLogin: string | null;
  body?: string | null;
  directives: AtlasPullRequestDirective[];
  id: string;
  mergeCommitSha: string | null;
  mergedByAvatarUrl: string | null;
  mergedByLogin: string | null;
  mergedAt: string;
  number: number;
  repositoryFullName: string;
  sourceId: string;
  title: string;
  url: string;
};

export type AtlasGitHubEvidenceSource = {
  repositoryFullName: string;
  sourceId: string;
};

export type AtlasPullRequestEvidenceReplicaChange = {
  id: string;
  pullRequest: AtlasObservedPullRequest | null;
  updatedAt: string;
};

export type AtlasPullRequestEvidenceReplicaStore =
  ReplicatedCollectionStorage<AtlasObservedPullRequest, string | null>;

export const githubEvidenceCollectionId = (repositoryFullName: string) =>
  `atlas:github-evidence:${repositoryFullName.toLowerCase()}`;

type GitHubPullRequest = {
  body?: unknown;
  html_url?: unknown;
  merge_commit_sha?: unknown;
  merged_by?: unknown;
  merged_at?: unknown;
  number?: unknown;
  title?: unknown;
  updated_at?: unknown;
  user?: unknown;
};

const directivePattern = /^Atlas-(Implements|Shapes)\s*:\s*(.*)$/i;
const inlineSeparatorPattern = /\s*[,;]\s*/;

const normalizeDirectiveTarget = (value: string) => {
  const trimmed = value.trim().replace(/^[-*+]\s+/, '').trim();
  const markdownLink = trimmed.match(/^\[[^\]]+\]\(([^)]+)\)$/);
  const target = (markdownLink?.[1] ?? trimmed).replace(/^`|`$/g, '').trim();

  return target.replace(/[.,;]+$/, '');
};

const addDirectiveTargets = (
  directives: AtlasPullRequestDirective[],
  kind: AtlasEvidenceBindingKind,
  value: string,
) => {
  for (const candidate of value.split(inlineSeparatorPattern)) {
    const target = normalizeDirectiveTarget(candidate);

    if (target && !directives.some(entry => entry.kind === kind && entry.target === target)) {
      directives.push({ kind, target });
    }
  }
};

export const parseAtlasPullRequestDirectives = (body: string | null | undefined) => {
  const directives: AtlasPullRequestDirective[] = [];
  let activeKind: AtlasEvidenceBindingKind | null = null;

  for (const sourceLine of body?.replaceAll('\r\n', '\n').split('\n') ?? []) {
    const line = sourceLine.trim();
    const directive = line.match(directivePattern);

    if (directive?.[1] !== undefined && directive[2] !== undefined) {
      activeKind = directive[1].toLowerCase() === 'implements' ? 'implements' : 'shapes';

      if (directive[2].trim()) {
        addDirectiveTargets(directives, activeKind, directive[2]);
        activeKind = null;
      }

      continue;
    }

    if (activeKind && /^[-*+]\s+/.test(line)) {
      addDirectiveTargets(directives, activeKind, line);
      continue;
    }

    if (!line) {
      activeKind = null;
      continue;
    }

    activeKind = null;
  }

  return directives;
};

const getAtlasRepository = (repoRoot: string) => {
  const configured = process.env.ATLAS_GITHUB_REPOSITORY?.trim();

  if (configured) {
    return parseGitHubRepositoryName(configured);
  }

  const vercelOwner = process.env.VERCEL_GIT_REPO_OWNER?.trim();
  const vercelSlug = process.env.VERCEL_GIT_REPO_SLUG?.trim();

  if (vercelOwner && vercelSlug) {
    return parseGitHubRepositoryName(`${vercelOwner}/${vercelSlug}`);
  }

  try {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
    ) as unknown;

    if (!packageJson || typeof packageJson !== 'object' || !('repository' in packageJson)) {
      return null;
    }

    const repository = packageJson.repository;
    const repositoryUrl =
      typeof repository === 'string'
        ? repository
        : repository &&
            typeof repository === 'object' &&
            'url' in repository &&
            typeof repository.url === 'string'
          ? repository.url
          : null;

    return repositoryUrl ? parseGitHubRepositoryName(repositoryUrl) : null;
  } catch {
    return null;
  }
};

export const listAtlasGitHubEvidenceSources = (repoRoot: string) => {
  const sources = loadAtlasSourceDefinitions(repoRoot).flatMap(source => {
    const repositoryFullName = parseGitHubRepositoryName(source.repository);

    return repositoryFullName ? [{ sourceId: source.id, repositoryFullName }] : [];
  });
  const atlasRepository = getAtlasRepository(repoRoot);

  if (atlasRepository) {
    sources.push({ sourceId: 'atlas', repositoryFullName: atlasRepository });
  }

  return [
    ...new Map(
      sources.map(source => [source.repositoryFullName.toLowerCase(), source] as const),
    ).values(),
  ];
};

const optionalString = (value: unknown) => (typeof value === 'string' ? value : null);

const optionalIdentifier = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : null;

const normalizeTimestamp = (value: unknown) => {
  if (typeof value !== 'string') return null;
  const timestamp = Date.parse(value);

  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
};

const readGitHubUser = (value: unknown) => {
  if (!value || typeof value !== 'object') {
    return { accountId: null, avatarUrl: null, login: null };
  }

  return {
    accountId: 'id' in value ? optionalIdentifier(value.id) : null,
    avatarUrl: 'avatar_url' in value ? optionalString(value.avatar_url) : null,
    login: 'login' in value ? optionalString(value.login) : null,
  };
};

const mapPullRequest = (
  pullRequest: GitHubPullRequest,
  source: AtlasGitHubEvidenceSource,
): AtlasObservedPullRequest | null => {
  if (
    typeof pullRequest.number !== 'number' ||
    typeof pullRequest.title !== 'string' ||
    typeof pullRequest.html_url !== 'string' ||
    typeof pullRequest.merged_at !== 'string'
  ) {
    return null;
  }

  const directives = parseAtlasPullRequestDirectives(optionalString(pullRequest.body));

  if (directives.length === 0) {
    return null;
  }

  const author = readGitHubUser(pullRequest.user);
  const mergedBy = readGitHubUser(pullRequest.merged_by);

  return {
    authorAvatarUrl: author.avatarUrl,
    authorProviderAccountId: author.accountId,
    authorLogin: author.login,
    body: optionalString(pullRequest.body),
    directives,
    id: `github:${source.repositoryFullName.toLowerCase()}#${pullRequest.number}`,
    mergeCommitSha: optionalString(pullRequest.merge_commit_sha),
    mergedByAvatarUrl: mergedBy.avatarUrl,
    mergedByLogin: mergedBy.login,
    mergedAt: pullRequest.merged_at,
    number: pullRequest.number,
    repositoryFullName: source.repositoryFullName,
    sourceId: source.sourceId,
    title: pullRequest.title,
    url: pullRequest.html_url,
  };
};

export const fetchAtlasPullRequestEvidence = async (input: {
  fetcher?: typeof fetch;
  maxPages?: number;
  source: AtlasGitHubEvidenceSource;
}) => {
  const observation = await fetchAtlasPullRequestEvidenceChanges(input);

  return observation.changes.flatMap(change => change.pullRequest ?? []);
};

export const fetchAtlasPullRequestEvidenceChanges = async (input: {
  fetcher?: typeof fetch;
  frontier?: string | null;
  maxPages?: number;
  source: AtlasGitHubEvidenceSource;
}) => {
  const fetcher = input.fetcher ?? fetch;
  const maxPages = input.maxPages ?? 20;
  const pageSize = 25;
  const headers = await getAtlasGitHubRequestHeaders({
    fetcher,
    repositoryFullName: input.source.repositoryFullName,
  });
  const changes: AtlasPullRequestEvidenceReplicaChange[] = [];
  const acceptedFrontier = normalizeTimestamp(input.frontier);
  let frontier = acceptedFrontier;
  let fetchedPullRequestCount = 0;
  let fetchedPageCount = 0;
  let crossedAcceptedFrontier = false;
  let complete = false;

  const hydrateMergeActor = async (pullRequest: AtlasObservedPullRequest) => {
    if (pullRequest.mergedByLogin || pullRequest.mergedByAvatarUrl) {
      return pullRequest;
    }

    const url = new URL(
      `/repos/${input.source.repositoryFullName}/pulls/${pullRequest.number}`,
      'https://api.github.com',
    );
    try {
      const response = await fetcher(url, {
        headers,
        next: {
          revalidate: 300,
          tags: [githubRepositoryCacheTag(input.source.repositoryFullName)],
        },
      });

      if (!response.ok) {
        return pullRequest;
      }

      const body: unknown = await response.json();

      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return pullRequest;
      }

      return mapPullRequest(body, input.source) ?? pullRequest;
    } catch {
      return pullRequest;
    }
  };

  for (let page = 1; page <= maxPages; page += 1) {
    const url = new URL(
      `/repos/${input.source.repositoryFullName}/pulls`,
      'https://api.github.com',
    );
    url.searchParams.set('state', 'closed');
    url.searchParams.set('sort', 'updated');
    url.searchParams.set('direction', 'desc');
    url.searchParams.set('per_page', String(pageSize));
    url.searchParams.set('page', String(page));

    const response = await fetcher(url, {
      headers,
      next: {
        revalidate: 300,
        tags: [githubRepositoryCacheTag(input.source.repositoryFullName)],
      },
    });

    if (!response.ok) {
      throw new Error(
        `GitHub pull request request failed for ${input.source.repositoryFullName} with ${response.status}`,
      );
    }

    const body: unknown = await response.json();

    if (!Array.isArray(body)) {
      throw new Error(
        `GitHub returned an invalid pull request list for ${input.source.repositoryFullName}`,
      );
    }

    fetchedPageCount += 1;
    fetchedPullRequestCount += body.length;
    const pageChanges = body.flatMap(pullRequest => {
      if (!pullRequest || typeof pullRequest !== 'object' || Array.isArray(pullRequest)) {
        return [];
      }

      const number = typeof pullRequest.number === 'number' ? pullRequest.number : null;
      const updatedAt = normalizeTimestamp(pullRequest.updated_at);
      if (number === null || !updatedAt) return [];

      const mapped = mapPullRequest(pullRequest, input.source);

      return [{
        id: `github:${input.source.repositoryFullName.toLowerCase()}#${number}`,
        pullRequest: mapped,
        updatedAt,
      }];
    });
    const hydratedChanges = await Promise.all(
      pageChanges.map(async change => ({
        ...change,
        pullRequest: change.pullRequest
          ? await hydrateMergeActor(change.pullRequest)
          : null,
      })),
    );

    changes.push(...hydratedChanges);
    for (const change of hydratedChanges) {
      if (!frontier || change.updatedAt > frontier) frontier = change.updatedAt;
    }

    crossedAcceptedFrontier = Boolean(
      acceptedFrontier && pageChanges.some(change => change.updatedAt < acceptedFrontier),
    );
    if (body.length < pageSize || crossedAcceptedFrontier) {
      complete = true;
      break;
    }
  }

  return { changes, complete, crossedAcceptedFrontier, fetchedPageCount, fetchedPullRequestCount, frontier };
};

export const pullRequestsFromAcceptedEvidence = (
  collections: readonly AtlasAcceptedPullRequestEvidence[],
): AtlasObservedPullRequest[] =>
  collections.flatMap(({ sourceId, snapshot }) =>
    snapshot.records.map(({ record }) => ({ ...record, sourceId })),
  );


type GitHubPullRequestSourceContext = {
  source: AtlasGitHubEvidenceSource;
  fetcher?: typeof fetch;
  requireComplete: boolean;
  mergedPullRequest?: AtlasMergedPullRequestInput;
  onFetch?: (metrics: {
    durationMs: number;
    mode: 'bootstrap' | 'incremental' | 'validation' | 'repair';
    fetchedPageCount: number;
    crossedAcceptedFrontier: boolean;
  }) => void;
};

export const githubPullRequests = ({
  repository,
}: {
  repository: string | ((source: AtlasGitHubEvidenceSource) => string);
}) => ({
  project: (pullRequests: readonly AtlasObservedPullRequest[]) => pullRequests.map(pullRequest => ({
    id: pullRequest.id,
    authorAvatarUrl: pullRequest.authorAvatarUrl,
    authorProviderAccountId: pullRequest.authorProviderAccountId,
    authorLogin: pullRequest.authorLogin,
    mergeCommitSha: pullRequest.mergeCommitSha,
    mergedByAvatarUrl: pullRequest.mergedByAvatarUrl,
    mergedByLogin: pullRequest.mergedByLogin,
    mergedAt: pullRequest.mergedAt,
    number: pullRequest.number,
    repositoryFullName: pullRequest.repositoryFullName,
    sourceId: pullRequest.sourceId,
    sourceAuthority: 'github' as const,
    sourceRevision: pullRequest.mergeCommitSha ?? pullRequest.mergedAt,
    observedAt: pullRequest.mergedAt,
    title: pullRequest.title,
    url: pullRequest.url,
  })),
  collection: (context: GitHubPullRequestSourceContext) => {
    const source = {
      ...context.source,
      repositoryFullName: typeof repository === 'string' ? repository : repository(context.source),
    };
    return {
      collectionId: githubEvidenceCollectionId(source.repositoryFullName),
      observer: {
        observe: async (acceptedFrontier, mode) => {
          const frontier = mode === 'incremental' ? acceptedFrontier : null;
          const fetchStartedAt = performance.now();
          const observation = await fetchAtlasPullRequestEvidenceChanges({
            fetcher: context.fetcher,
            frontier,
            source,
          });
          context.onFetch?.({
            durationMs: performance.now() - fetchStartedAt,
            mode,
            fetchedPageCount: observation.fetchedPageCount,
            crossedAcceptedFrontier: observation.crossedAcceptedFrontier,
          });
          if (!observation.complete && (context.requireComplete || mode === 'validation' || mode === 'repair')) {
            throw new Error(`GitHub evidence page limit reached for ${source.repositoryFullName}.`);
          }
          const byId = new Map<string, AtlasPullRequestEvidenceReplicaChange>();
          for (const change of observation.changes) {
            const previous = byId.get(change.id);
            if ((!frontier || change.updatedAt >= frontier) &&
              (!previous || change.updatedAt > previous.updatedAt)) {
              byId.set(change.id, change);
            }
          }
          const merged = context.mergedPullRequest;
          if (merged?.repositoryFullName.toLowerCase() === source.repositoryFullName.toLowerCase()) {
            const id = `github:${source.repositoryFullName.toLowerCase()}#${merged.number}`;
            const updatedAt = normalizeTimestamp(merged.mergedAt);
            const observed = byId.get(id);
            const directives = parseAtlasPullRequestDirectives(merged.body);
            // Keep a signed positive observation while the list catches up. A provider observation
            // at or after the merge takes precedence, including an explicit removal.
            if (updatedAt && (!frontier || updatedAt >= frontier) &&
              (!observed || observed.updatedAt < updatedAt) && directives.length > 0) {
              byId.set(id, {
                id,
                updatedAt,
                pullRequest: {
                  id,
                  sourceId: source.sourceId,
                  repositoryFullName: source.repositoryFullName,
                  number: merged.number,
                  title: merged.title,
                  url: merged.url,
                  body: merged.body,
                  directives,
                  authorAvatarUrl: merged.authorAvatarUrl ?? null,
                  authorLogin: merged.authorLogin,
                  authorProviderAccountId: merged.authorProviderAccountId,
                  mergeCommitSha: merged.mergeCommitSha,
                  mergedAt: merged.mergedAt,
                  mergedByLogin: null,
                  mergedByAvatarUrl: null,
                },
              });
            }
          }
          return {
            changes: Array.from(byId.values(), ({ id, pullRequest }) =>
              pullRequest ? { kind: 'put', id, record: pullRequest } : { kind: 'remove', id },
            ),
            targetFrontier: observation.frontier,
            fetched: observation.fetchedPullRequestCount,
            diagnostics: [],
            completeness: mode === 'incremental' ? 'candidate' : 'complete',
          };
        },
      },
    };
  },
} satisfies ReplicatedEntityCollectionSource<
  GitHubPullRequestSourceContext,
  AtlasObservedPullRequest,
  string | null,
  { id: string }
>);
