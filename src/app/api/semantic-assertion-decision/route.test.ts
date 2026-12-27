import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from './route';

const fixtures = vi.hoisted(() => ({
  workspace: vi.fn(),
  nodeContent: vi.fn(),
  query: vi.fn(),
}));

vi.mock('@/auth/server', () => ({
  getAtlasRequestAccess: async () => ({ canRead: true, viewer: { id: 'reviewer' } }),
}));
vi.mock('@/atlas/workspace/workspace-access', () => ({
  getAtlasReadableWorkspaceForUser: fixtures.workspace,
}));
vi.mock('@/atlas/server/atlas-composition', () => ({
  getAtlasServerApplication: async () => ({ getProjectionNodeContent: fixtures.nodeContent }),
}));
vi.mock('@/database/postgres-pool', () => ({
  getAtlasPostgresPool: () => ({ query: fixtures.query }),
}));

const snapshot = JSON.stringify({
  statement: 'The mirror uses effective Field order.',
  question: 'Should the language guarantee this order?',
  evidence: 'https://example.org/implementation',
});
const decision = {
  outcome: 'implementation-choice',
  rationale: 'The language leaves reflection order unspecified.',
  decidedBy: 'Reviewer',
  decidedAt: '2026-12-24T00:00:00.000Z',
};
const target = { workspace: 'wollok', nodeId: 'linearization', snapshot };
const url = 'http://localhost/api/semantic-assertion-decision';
const submit = () => POST(new Request(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...target, outcome: decision.outcome, rationale: decision.rationale }),
}));

describe('semantic assertion decision', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('DATABASE_URL', 'postgres://fixture');
    fixtures.workspace.mockResolvedValue({ id: 'workspace', role: 'collaborator' });
    fixtures.nodeContent.mockResolvedValue(['## Review', '', '```atlas-assertion', snapshot, '```', ''].join('\n'));
    fixtures.query.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it('records the authenticated reviewer and returns the decision on reload', async () => {
    fixtures.query.mockResolvedValueOnce({ rowCount: 1 }).mockResolvedValue({ rows: [decision] });
    expect(await (await submit()).json()).toEqual({ decision, canDecide: true, workspaceId: 'workspace' });
    expect(fixtures.query.mock.calls[0]?.[1]).toEqual([
      'workspace', 'linearization', expect.any(String), snapshot, decision.outcome, decision.rationale, 'reviewer',
    ]);
    expect(await (await GET(new Request(`${url}?${new URLSearchParams(target)}`))).json())
      .toEqual({ decision, canDecide: true, workspaceId: 'workspace' });
  });

  it('rejects a viewer and rejects a snapshot that has been removed', async () => {
    fixtures.workspace.mockResolvedValueOnce({ id: 'workspace', role: 'viewer' });
    expect((await submit()).status).toBe(403);
    fixtures.nodeContent.mockResolvedValueOnce('Replaced published assertion');
    expect((await submit()).status).toBe(404);
    expect(fixtures.query).not.toHaveBeenCalled();
  });

  it('preserves the first decision on a competing submission', async () => {
    fixtures.query.mockResolvedValue({ rowCount: 0 });
    expect((await submit()).status).toBe(409);
    expect(fixtures.query).toHaveBeenCalledOnce();
  });
});
