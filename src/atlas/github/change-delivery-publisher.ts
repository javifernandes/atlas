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

const readOpenPull = async (
  request: (path: string) => Promise<{ body: unknown }>,
  repository: string,
  branchName: string,
  number: number,
) => {
  const { body } = await request(`/pulls/${number}`);
  const head = objectValue(body, 'head');
  const sha = stringValue(head, 'sha');
  if (stringValue(body, 'state') !== 'open' || stringValue(head, 'ref') !== branchName ||
      stringValue(objectValue(head, 'repo'), 'full_name')?.toLowerCase() !== repository.toLowerCase() || !sha) {
    throw new Error('The original Pull Request is no longer open on the expected branch.');
  }
  return { body, sha };
};

const encodeSourcePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

export const createGitHubChangeDeliveryPublisher = (
  fetcher: typeof fetch = fetch,
): AtlasChangeDeliveryPublisher => ({
  readOpenPullRequest: input => Effect.tryPromise({
    try: async () => {
      const headers = await getAtlasGitHubRequestHeaders({
        fetcher, repositoryFullName: input.repository,
      });
      const request = (path: string) => requestJson({ fetcher, headers, path: `/repos/${input.repository}${path}` });
      const { sha } = await readOpenPull(request, input.repository, input.branchName, input.pullRequestNumber);
      const { body } = await request(`/contents/${encodeSourcePath(input.sourcePath)}?ref=${encodeURIComponent(sha)}`);
      const encoded = stringValue(body, 'content');
      if (encoded === null || stringValue(body, 'encoding') !== 'base64') {
        throw new Error('GitHub did not return the file from the Pull Request head.');
      }
      return { head: sha, content: Buffer.from(encoded, 'base64').toString('utf8') };
    },
    catch: cause => cause instanceof Error ? cause : new Error('Could not read the Pull Request.'),
  }),
  publish: input => Effect.tryPromise({
    try: async () => {
      const headers = await getAtlasGitHubRequestHeaders({
        fetcher,
        repositoryFullName: input.repository,
      });
      const baseRef = normalizeBaseRef(input.baseRef);
      const repositoryPath = `/repos/${input.repository}`;
      const branchPath = `${repositoryPath}/git/ref/heads/${encodeURIComponent(input.branchName)}`;
      if (input.existingPullRequestNumber !== undefined) {
        const request = (path: string, method?: string, body?: unknown) =>
          requestJson({ fetcher, headers, path: repositoryPath + path, method, body });
        const number = input.existingPullRequestNumber;
        const expected = input.baseProviderRevision;
        const pull = await readOpenPull(request, input.repository, input.branchName, number);
        const { body: parent } = await request(`/git/commits/${expected}`);
        const baseTree = stringValue(objectValue(parent, 'tree'), 'sha');
        if (!baseTree) throw new Error('GitHub did not return the reviewed commit tree.');
        const { body: tree } = await request('/git/trees', 'POST', {
          base_tree: baseTree,
          tree: [{ path: input.sourcePath, mode: '100644', type: 'blob', content: input.content }],
        });
        const treeSha = stringValue(tree, 'sha');
        if (!treeSha) throw new Error('GitHub did not return the updated tree.');
        const commitMessage = `${input.title}\n\nAtlas change: ${input.changeId ?? ''}`;
        if (pull.sha !== expected) {
          const { body: tip } = await request(`/git/commits/${pull.sha}`);
          const parents = objectValue(tip, 'parents');
          if (!input.changeId || !Array.isArray(parents) || parents.length !== 1 ||
              stringValue(parents[0], 'sha') !== expected || stringValue(tip, 'message') !== commitMessage ||
              stringValue(objectValue(tip, 'tree'), 'sha') !== treeSha) {
            throw new Error('The Pull Request branch changed. Request a fresh proposal from its current head.');
          }
          const receipt = publicationFromPullRequest(pull.body, input.branchName, pull.sha);
          if (!receipt) throw new Error('GitHub returned an invalid Pull Request response.');
          return receipt;
        }
        const { body: commit } = await request('/git/commits', 'POST', {
          message: commitMessage, tree: treeSha, parents: [expected],
        });
        const commitSha = stringValue(commit, 'sha');
        if (!commitSha) throw new Error('GitHub did not return the follow-up commit.');
        const latest = await readOpenPull(request, input.repository, input.branchName, number);
        if (latest.sha !== expected) throw new Error('The Pull Request branch changed before publication.');
        await request(`/git/refs/heads/${encodeURIComponent(input.branchName)}`, 'PATCH', {
          sha: commitSha, force: false,
        });
        const receipt = publicationFromPullRequest(latest.body, input.branchName, commitSha);
        if (!receipt) throw new Error('GitHub returned an invalid Pull Request response.');
        return receipt;
      }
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
