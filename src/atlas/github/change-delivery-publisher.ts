import { Effect } from 'effect';

import { getAtlasGitHubRequestHeaders } from './installation-client';
import type {
  AtlasChangeDeliveryReceipt,
  AtlasChangeDeliveryPublisher,
} from '../sources/change-delivery-publisher';

const apiBase = 'https://api.github.com';

const parseBody = async (response: Response) => {
  const text = await response.text();
  return text ? JSON.parse(text) as unknown : null;
};

const messageFrom = (body: unknown, fallback: string) =>
  body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
    ? body.message
    : fallback;

const objectValue = (body: unknown, key: string): unknown =>
  body && typeof body === 'object' && key in body
    ? (body as Record<string, unknown>)[key]
    : undefined;

const stringValue = (body: unknown, key: string) => {
  const value = objectValue(body, key);
  return typeof value === 'string' ? value : null;
};

const requestJson = async (input: {
  fetcher: typeof fetch;
  headers: Awaited<ReturnType<typeof getAtlasGitHubRequestHeaders>>;
  method?: string;
  path: string;
  body?: unknown;
  allow?: number[];
}) => {
  const response = await input.fetcher(`${apiBase}${input.path}`, {
    cache: 'no-store',
    headers: {
      ...input.headers,
      ...(input.body ? { 'Content-Type': 'application/json' } : {}),
    },
    method: input.method,
    body: input.body ? JSON.stringify(input.body) : undefined,
  });
  const body = await parseBody(response);
  if (!response.ok && !input.allow?.includes(response.status)) {
    throw new Error(messageFrom(body, `GitHub request failed with ${response.status}.`));
  }
  return { body, status: response.status };
};

const normalizeBaseRef = (value: string) => value.replace(/^refs\/heads\//, '');

const refSha = (body: unknown) => {
  const object = objectValue(body, 'object');
  return stringValue(object, 'sha');
};

const publicationFromPullRequest = (
  body: unknown,
  branchName: string,
  commitSha: string,
): AtlasChangeDeliveryReceipt | null => {
  const number = objectValue(body, 'number');
  const url = stringValue(body, 'html_url');
  return typeof number === 'number' && url
    ? {
        provider: 'github',
        mode: 'pull-request',
        providerRevision: commitSha,
        externalRef: { kind: 'pull-request', id: String(number), url },
        metadata: { branchName, readyForReview: true },
      }
    : null;
};

export const createGitHubChangeDeliveryPublisher = (
  fetcher: typeof fetch = fetch,
): AtlasChangeDeliveryPublisher => ({
  publish: input => Effect.tryPromise({
    try: async () => {
      const headers = await getAtlasGitHubRequestHeaders({
        fetcher,
        repositoryFullName: input.repository,
      });
      const baseRef = normalizeBaseRef(input.baseRef);
      const repositoryPath = `/repos/${input.repository}`;
      const branchPath = `${repositoryPath}/git/ref/heads/${encodeURIComponent(input.branchName)}`;
      const existingBranch = await requestJson({
        fetcher,
        headers,
        path: branchPath,
        allow: [404],
      });
      let branchSha = refSha(existingBranch.body);
      if (existingBranch.status === 404) {
        const base = await requestJson({
          fetcher,
          headers,
          path: `${repositoryPath}/git/ref/heads/${encodeURIComponent(baseRef)}`,
        });
        if (refSha(base.body) !== input.baseProviderRevision) {
          throw new Error('The Source branch advanced after this change was accepted. Create a fresh proposal before publishing.');
        }
        await requestJson({
          fetcher,
          headers,
          method: 'POST',
          path: `${repositoryPath}/git/refs`,
          body: { ref: `refs/heads/${input.branchName}`, sha: input.baseProviderRevision },
        });
        branchSha = input.baseProviderRevision;
      }

      const encodedPath = input.sourcePath.split('/').map(encodeURIComponent).join('/');
      const source = await requestJson({
        fetcher,
        headers,
        path: `${repositoryPath}/contents/${encodedPath}?ref=${encodeURIComponent(input.branchName)}`,
      });
      const sourceSha = stringValue(source.body, 'sha');
      if (!sourceSha) throw new Error('GitHub returned an invalid Source file response.');
      const encodedCurrentContent = stringValue(source.body, 'content')?.replace(/\s/g, '');
      const contentAlreadyPublished = encodedCurrentContent
        ? Buffer.from(encodedCurrentContent, 'base64').toString('utf8') === input.content
        : false;
      let commitSha = contentAlreadyPublished ? branchSha : null;
      if (!contentAlreadyPublished) {
        const update = await requestJson({
          fetcher,
          headers,
          method: 'PUT',
          path: `${repositoryPath}/contents/${encodedPath}`,
          body: {
            branch: input.branchName,
            content: Buffer.from(input.content).toString('base64'),
            message: input.title,
            sha: sourceSha,
          },
        });
        commitSha = stringValue(objectValue(update.body, 'commit'), 'sha');
      }
      if (!commitSha) throw new Error('GitHub returned an invalid commit response.');

      const owner = input.repository.split('/')[0];
      const existingPulls = await requestJson({
        fetcher,
        headers,
        path: `${repositoryPath}/pulls?state=open&head=${encodeURIComponent(`${owner}:${input.branchName}`)}&base=${encodeURIComponent(baseRef)}`,
      });
      const existingPull = Array.isArray(existingPulls.body) ? existingPulls.body[0] : null;
      const existingPublication = publicationFromPullRequest(existingPull, input.branchName, commitSha);
      if (existingPublication) return existingPublication;

      const pullRequest = await requestJson({
        fetcher,
        headers,
        method: 'POST',
        path: `${repositoryPath}/pulls`,
        body: {
          base: baseRef,
          body: 'Proposed and accepted in Atlas.',
          draft: false,
          head: input.branchName,
          title: input.title,
        },
      });
      const publication = publicationFromPullRequest(pullRequest.body, input.branchName, commitSha);
      if (!publication) throw new Error('GitHub returned an invalid Pull Request response.');
      return publication;
    },
    catch: cause => cause instanceof Error ? cause : new Error('GitHub publication failed.'),
  }),
});
