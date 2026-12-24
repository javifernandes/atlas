import { Effect } from 'effect';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createGitHubChangeDeliveryPublisher } from './change-delivery-publisher';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

describe('GitHub change delivery publisher', () => {
  afterEach(() => {
    delete process.env.ATLAS_GITHUB_TOKEN;
  });

  it.each(['open', 'advanced', 'closed'] as const)('guards PR updates when the target is %s', async state => {
    process.env.ATLAS_GITHUB_TOKEN = 'test-token';
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/pulls/42')) return json({
        number: 42,
        html_url: 'https://github.com/acme/atlas/pull/42',
        state: state === 'closed' ? 'closed' : 'open',
        head: { ref: 'atlas/change', repo: { full_name: 'acme/atlas' }, sha: state === 'advanced' ? 'other' : 'reviewed' },
      });
      if (path.endsWith('/git/commits/reviewed')) return json({ tree: { sha: 'base-tree' } });
      if (path.endsWith('/git/commits/other')) return json({ message: 'Unrelated commit' });
      if (path.endsWith('/git/trees')) return json({ sha: 'new-tree' });
      if (path.endsWith('/git/commits')) {
        expect(JSON.parse(String(init?.body))).toMatchObject({ parents: ['reviewed'], tree: 'new-tree' });
        return json({ sha: 'new-commit' });
      }
      if (path.endsWith('/git/refs/heads/atlas%2Fchange') && init?.method === 'PATCH') {
        expect(JSON.parse(String(init.body))).toEqual({ sha: 'new-commit', force: false });
        return json({});
      }
      throw new Error(`Unexpected GitHub request: ${path}`);
    });
    const result = Effect.runPromise(createGitHubChangeDeliveryPublisher(fetcher as typeof fetch).publish({
      repository: 'acme/atlas',
      baseRef: 'main',
      baseProviderRevision: 'reviewed',
      branchName: 'atlas/change',
      existingPullRequestNumber: 42,
      changeId: 'follow-up-1',
      sourcePath: 'atlas/items/example.md',
      content: 'Revised content',
      title: 'Update example',
    }));
    if (state === 'open') {
      await expect(result).resolves.toMatchObject({ providerRevision: 'new-commit', externalRef: { id: '42' } });
    } else {
      await expect(result).rejects.toThrow(state === 'closed' ? 'no longer open' : 'branch changed');
    }
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(state === 'open' ? 1 : 0);
  });

  it('creates a branch, commit, and ready Pull Request from an exact base revision', async () => {
    process.env.ATLAS_GITHUB_TOKEN = 'test-token';
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/git/ref/heads/main')) return json({ object: { sha: 'base-sha' } });
      if (url.pathname.endsWith('/git/ref/heads/atlas%2Fchange-12345678')) return json({ message: 'Not Found' }, 404);
      if (url.pathname.endsWith('/git/refs')) return json({ ref: 'refs/heads/atlas/change-12345678' }, 201);
      if (url.pathname.endsWith('/contents/atlas/items/example.md') && init?.method === 'PUT') return json({ commit: { sha: 'commit-sha' } });
      if (url.pathname.endsWith('/contents/atlas/items/example.md')) return json({ sha: 'blob-sha' });
      if (url.pathname.endsWith('/pulls') && init?.method !== 'POST') return json([]);
      if (url.pathname.endsWith('/pulls') && init?.method === 'POST') return json({ number: 42, html_url: 'https://github.com/acme/atlas/pull/42' }, 201);
      throw new Error(`Unexpected GitHub request: ${init?.method ?? 'GET'} ${url}`);
    }) as unknown as typeof fetch;

    const result = await Effect.runPromise(createGitHubChangeDeliveryPublisher(fetcher).publish({
      repository: 'acme/atlas',
      baseRef: 'main',
      baseProviderRevision: 'base-sha',
      branchName: 'atlas/change-12345678',
      sourcePath: 'atlas/items/example.md',
      content: 'Revised content',
      title: 'Update example',
    }));

    expect(result).toEqual({
      provider: 'github',
      mode: 'pull-request',
      providerRevision: 'commit-sha',
      externalRef: {
        kind: 'pull-request',
        id: '42',
        url: 'https://github.com/acme/atlas/pull/42',
      },
      metadata: { branchName: 'atlas/change-12345678', readyForReview: true },
    });
    const createPull = vi.mocked(fetcher).mock.calls.find(([, init]) => init?.method === 'POST' && String(init.body).includes('"draft":false'));
    expect(createPull).toBeDefined();
  });

  it('refuses publication when the Source branch advanced', async () => {
    process.env.ATLAS_GITHUB_TOKEN = 'test-token';
    const fetcher = vi.fn(async (input: string | URL | Request) =>
      String(input).includes('atlas%2Fchange-12345678')
        ? json({ message: 'Not Found' }, 404)
        : json({ object: { sha: 'newer-sha' } })) as unknown as typeof fetch;

    await expect(Effect.runPromise(createGitHubChangeDeliveryPublisher(fetcher).publish({
      repository: 'acme/atlas',
      baseRef: 'main',
      baseProviderRevision: 'base-sha',
      branchName: 'atlas/change-12345678',
      sourcePath: 'atlas/items/example.md',
      content: 'Revised content',
      title: 'Update example',
    }))).rejects.toThrow('Source branch advanced');
  });
});
