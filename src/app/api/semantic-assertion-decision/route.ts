import { createHash } from 'node:crypto';

import { findPendingAssertion, type SemanticDecision } from '@/atlas/model/semantic-assertion';
import { getAtlasServerApplication } from '@/atlas/server/atlas-composition';
import { getAtlasReadableWorkspaceForUser } from '@/atlas/workspace/workspace-access';
import { getAtlasRequestAccess } from '@/auth/server';
import { getAtlasPostgresPool } from '@/database/postgres-pool';

export const dynamic = 'force-dynamic';

const respond = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });

const handle = async (request: Request) => {
  const access = await getAtlasRequestAccess(request.headers);
  if (!access.canRead || !access.viewer) return respond({ message: 'Sign in to review this assertion.' }, 401);
  const userId = access.viewer.id;
  const url = new URL(request.url);
  const write = request.method === 'POST';
  if (write && request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') {
    return respond({ message: 'Expected a JSON decision.' }, 415);
  }
  const body = write ? await request.json().catch(() => null) : null;
  const slug = write ? body?.workspace : url.searchParams.get('workspace');
  const nodeId = write ? body?.nodeId : url.searchParams.get('nodeId');
  const snapshot = write ? body?.snapshot : url.searchParams.get('snapshot');
  if (typeof slug !== 'string' || !slug || typeof nodeId !== 'string' || !nodeId ||
      typeof snapshot !== 'string' || !snapshot || snapshot.length > 6000) {
    return respond({ message: 'An Item and assertion are required.' }, 400);
  }

  const workspace = await getAtlasReadableWorkspaceForUser(userId, slug);
  if (!workspace) return respond({ message: 'Workspace unavailable.' }, 404);
  const canDecide = workspace.role === 'owner' || workspace.role === 'collaborator';
  if (write && !canDecide) return respond({ message: 'Only owners and collaborators can decide.' }, 403);
  const atlas = await getAtlasServerApplication();
  const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString || !('getProjectionNodeContent' in atlas)) {
    return respond({ message: 'Assertion decisions require a persistent workspace.' }, 503);
  }
  const markdown = await atlas.getProjectionNodeContent(nodeId, workspace.id);
  if (!markdown || !findPendingAssertion(markdown, snapshot)) {
    return respond({ message: 'This version of the assertion is unavailable.' }, 404);
  }
  const pool = getAtlasPostgresPool(connectionString);
  const key = [workspace.id, nodeId, createHash('sha256').update(snapshot).digest('hex')];

  if (write) {
    const outcome = body?.outcome;
    const rationale = typeof body?.rationale === 'string' ? body.rationale.trim() : '';
    if ((outcome !== 'language-contract' && outcome !== 'implementation-choice') ||
        !rationale || rationale.length > 4000) {
      return respond({ message: 'Choose an outcome and explain why (up to 4,000 characters).' }, 400);
    }
    const saved = await pool.query(
      `INSERT INTO atlas_semantic_assertion_decisions
         (workspace_id, item_id, assertion_digest, assertion, outcome, rationale, decided_by_user_id)
       SELECT $1, $2, $3, $4::jsonb, $5, $6, $7
       FROM atlas_workspace_memberships
       WHERE workspace_id = $1 AND user_id = $7 AND status = 'active' AND role IN ('owner', 'collaborator')
       FOR SHARE
       ON CONFLICT DO NOTHING`,
      [...key, snapshot, outcome, rationale, userId],
    );
    if (!saved.rowCount) return respond({ message: 'The assertion was already decided or your access changed. Reload to check its status.' }, 409);
  }
  const { rows } = await pool.query<SemanticDecision>(
    `SELECT d.outcome, d.rationale, u.name AS "decidedBy", d.decided_at AS "decidedAt"
     FROM atlas_semantic_assertion_decisions d
     JOIN atlas_auth_users u ON u.id = d.decided_by_user_id
     WHERE d.workspace_id = $1 AND d.item_id = $2 AND d.assertion_digest = $3`,
    key,
  );
  return respond({ decision: rows[0] ?? null, canDecide, workspaceId: workspace.id });
};

export const GET = handle;
export const POST = handle;
