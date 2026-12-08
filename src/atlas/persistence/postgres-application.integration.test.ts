// @vitest-environment node

import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { inferPostgresMappings, inspectPostgresDataGraphSchema } from '@ontahi/postgres/data-graph';
import { createPostgresReplicatedCollectionStorage } from '@ontahi/postgres';
import { withInvocationContext } from '@ontahi/core/runtime/server';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { getMigrations } from 'better-auth/db/migration';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  atlasEntities,
  EvidenceBindingChanged,
  type AtlasMergedPullRequestInput,
  type AtlasRepositoryPushInput,
} from '../domain/atlas-application';
import { loadAtlasPullRequestEvidenceObservation } from '../github/load-pull-request-evidence';
import type { AtlasObservedPullRequest } from '../github/pull-request-evidence';
import { createLocalMarkdownReplica } from '../sources/local-markdown-replica';
import { normalizeAtlasSourceRecord } from '../sources/normalized-source';
import {
  atlasSourceRef,
  deriveAtlasSourceChangeSet,
} from '../sources/source-changeset';
import { buildPlanWorkstreamSnapshotFromFiles } from '../markdown/build-snapshot';
import {
  ATLAS_PARSED_RECORD_MATERIALIZER_ID,
  ATLAS_PARSED_RECORD_MATERIALIZER_VERSION,
  parseAtlasSourceRecordArtifact,
} from '../markdown/parsed-record-artifact';
import {
  createAtlasWorkspaceAccessStore,
  DEFAULT_ATLAS_WORKSPACE_ID,
} from '../workspace/workspace-access';
import { backfillCanonicalAtlasWorkspaceOwner } from '../workspace/backfill-source-installations';
import { readAtlasAuthConfiguration } from '../../auth/config';
import { createAtlasAuth, createAtlasAuthOptions } from '../../auth/server';
import { runAtlasMigrations } from './migrations';
import {
  createAtlasParsedRecordMaterializationStore,
  type AtlasParsedRecordMaterializationCheckpoint,
} from './parsed-record-materialization-store';
import { createAtlasPostgresApplication } from './postgres-application';
import { atlasPostgresMappingOverrides } from './postgres-mapping';
import type { AtlasPostgresQueryObservation } from './postgres-observability';
import {
  composeIncrementalSourceProjection,
  type AtlasProjectionSourceBaseline,
} from '../server/load-atlas-projection';

const externalConnectionString =
  process.env.ATLAS_POSTGRES_TEST_URL ??
  (process.env.ATLAS_POSTGRES_TEST_TARGET === 'neon'
    ? process.env.DATABASE_URL_UNPOOLED
    : undefined);
const postgresTestTimeout = externalConnectionString ? 120_000 : 30_000;
const describePostgres = process.env.ATLAS_POSTGRES_TEST_ENABLED === '1' ? describe : describe.skip;

describePostgres('Atlas PostgreSQL persistence', () => {
  const schema = `atlas_test_${randomUUID().replaceAll('-', '')}`;
  const sourceFiles = [
    {
      path: 'plans/current/116-persistence.md',
      source: 'atlas',
      content: '# 116. Persistence\n\nStatus: current\n',
    },
    {
      path: 'plans/current/117-secondary.md',
      source: 'atlas',
      content: '# 117. Secondary Lineage\n\nStatus: current\n',
    },
    {
      path: 'atlas/items/persistence.md',
      source: 'atlas',
      content: `---
id: atlas.persistence
kind: capability
title: Atlas Persistence
status: shaping
horizon: now
relatedPlans:
  - plans/current/116-persistence.md
---

Durable Atlas projection.
`,
    },
  ];
  const records = sourceFiles.map(normalizeAtlasSourceRecord);
  const sourceRevisions = [
    {
      id: 'atlas:markdown:test-revision',
      sourceId: 'atlas',
      repository: 'javifernandes/atlas',
      authority: 'markdown' as const,
      revision: 'test-revision',
      revisionKind: 'git' as const,
      observedAt: '2026-09-02T00:00:00.000Z',
    },
  ];
  const observedPullRequest: AtlasObservedPullRequest = {
    authorAvatarUrl: null,
    authorProviderAccountId: 'github-user-123',
    authorLogin: 'javi',
    directives: [{ kind: 'implements', target: 'atlas://plans/116-persistence' }],
    id: 'github:javifernandes/atlas#14',
    mergeCommitSha: 'merge-14',
    mergedByAvatarUrl: null,
    mergedByLogin: 'javi',
    mergedAt: '2026-09-02T01:00:00.000Z',
    number: 14,
    repositoryFullName: 'javifernandes/atlas',
    sourceId: 'atlas',
    title: 'Persist Atlas',
    url: 'https://github.com/javifernandes/atlas/pull/14',
  };
  let observedAtSequence = 0;
  let evidenceAvailable = true;
  let container: StartedPostgreSqlContainer | undefined;
  let connectionString!: string;
  let adminPool!: Pool;
  let pool!: Pool;
  let atlas!: ReturnType<typeof createAtlasPostgresApplication>;
  let loadProjectionCalls = 0;
  const projectionBaselines: Array<AtlasProjectionSourceBaseline | undefined> = [];
  const loadProjection = async (
    _request?: unknown,
    baseline?: AtlasProjectionSourceBaseline,
  ) => {
    loadProjectionCalls += 1;
    projectionBaselines.push(baseline);
    return {
      acceptedPullRequestEvidence: evidenceAvailable
        ? [
            {
              sourceId: 'atlas',
              snapshot: {
                frontier: '2026-09-02T00:00:00.000Z',
                records: [{ id: observedPullRequest.id, record: observedPullRequest }],
              },
            },
          ]
        : [],
      evidenceFailures: evidenceAvailable
        ? []
        : [
            {
              repositoryFullName: 'javifernandes/atlas',
              sourceId: 'atlas',
              message: 'temporary GitHub failure',
            },
          ],
      evidenceSourceIds: evidenceAvailable ? ['atlas'] : [],
      observedAt: new Date(Date.UTC(2026, 8, 2, 0, 0, observedAtSequence++)).toISOString(),
      observedPullRequests: [],
      records,
      sourceRevisions,
    };
  };
  const startPostgres = async () => {
    container = await new PostgreSqlContainer('postgres:18-alpine').start();
    return container;
  };

  beforeAll(async () => {
    connectionString = externalConnectionString ?? (await startPostgres()).getConnectionUri();

    adminPool = new Pool({ connectionString, max: 1 });
    pool = new Pool({
      connectionString,
      max: 3,
      options: `-c search_path=${schema}`,
    });
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    atlas = createAtlasPostgresApplication({ pool, loadProjection });
  }, 180_000);

  afterAll(async () => {
    await pool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
      await adminPool.end();
    }
    await container?.stop();
  }, 180_000);

  it('migrates an empty schema repeatedly and matches the Ontahi model', async () => {
    await expect(runAtlasMigrations({ pool })).resolves.toMatchObject({
      applied: [
        '001-atlas-postgres-projection.sql',
        '002-projection-reconciliation-diagnostics.sql',
        '003-source-record-physical-identity.sql',
        '004-projection-reconciliation-lock.sql',
        '005-projection-revision-observation-order.sql',
        '006-persistent-users-and-linked-accounts.sql',
        '007-implicit-execution-streams.sql',
        '008-explicit-execution-stream-forks.sql',
        '009-session-archive-and-last-activity.sql',
        '010-github-merge-catch-up.sql',
        '011-workspace-ownership.sql',
        '012-workspace-sources.sql',
        '013-workspace-contributors.sql',
        '014-dynamic-workspaces.sql',
        '015-workspace-source-imports.sql',
        '016-workspace-source-github-installations.sql',
        '017-workspace-webhook-import-provenance.sql',
        '018-ontahi-task-runs.sql',
        '019-workspace-source-removal.sql',
        '020-atlas-item-type-bindings.sql',
        '021-source-change-sets.sql',
        '021-workspace-model-connections.sql',
        '022-workspace-model-connection-deepseek.sql',
        '023-workspace-model-connection-selection.sql',
        '024-materialization-checkpoints.sql',
        '025-workspace-invitations.sql',
        '026-github-pull-request-evidence-replica.sql',
        '027-ontahi-github-evidence-replica.sql',
        '028-workspace-import-pull-request-metadata.sql',
        '029-ontahi-alpha28-task-storage.sql',
        '030-atlas-item-translations.sql',
        '031-ontahi-alpha29-task-discovery.sql',
      ],
      skipped: [],
    });
    await expect(runAtlasMigrations({ pool })).resolves.toMatchObject({
      applied: [],
      skipped: expect.arrayContaining(['001-atlas-postgres-projection.sql']),
    });

    inferPostgresMappings(atlasEntities, { overrides: atlasPostgresMappingOverrides });
    await expect(
      inspectPostgresDataGraphSchema({ entities: atlasEntities, pool, schema }),
    ).resolves.toMatchObject({ ok: true, issues: [] });

    const authOptions = createAtlasAuthOptions(
      readAtlasAuthConfiguration({
        ATLAS_AUTH_GITHUB_CLIENT_ID: 'github-client',
        ATLAS_AUTH_GITHUB_CLIENT_SECRET: 'github-secret',
        BETTER_AUTH_SECRET: 'a-high-entropy-secret-with-at-least-32-characters',
        BETTER_AUTH_URL: 'http://localhost:3000',
        DATABASE_URL: connectionString,
      }),
      pool,
    );
    const authMigrations = await getMigrations(authOptions, { throwOnUnsafe: false });

    expect(authMigrations).toMatchObject({
      toBeAdded: [],
      toBeAddedIndexes: [],
      toBeCreated: [],
      unsafeChanges: [],
    });
  }, postgresTestTimeout);

  it('resumes local Markdown observation through the active PostgreSQL Entity storage', async () => {
    const repoRoot = await mkdtemp(path.join(os.tmpdir(), 'atlas-postgres-local-replica-'));
    try {
      await mkdir(path.join(repoRoot, 'plans'));
      const file = path.join(repoRoot, 'plans/200-local.md');
      await writeFile(file, '# Local Plan');
      const context = { repoRoot, workspaceId: 'local-test' };
      const activeStorage = atlas.application.storage;
      const initial = await createLocalMarkdownReplica(context, activeStorage).run();
      expect(initial).toMatchObject({ status: 'accepted', metrics: { fetched: 1, changed: 1 } });

      const resumed = createLocalMarkdownReplica(context, activeStorage);
      expect(await resumed.current()).toEqual(initial.snapshot);
      await expect(resumed.run()).resolves.toMatchObject({
        status: 'accepted', metrics: { fetched: 0, reused: 1 },
      });
      await rm(file);
      const removed = await resumed.run();
      expect(removed).toMatchObject({
        status: 'accepted', snapshot: { records: [] }, metrics: { changed: 1 },
      });
      expect((await resumed.run('repair')).snapshot).toEqual(removed.snapshot);
    } finally {
      await rm(repoRoot, { recursive: true, force: true });
    }
  }, postgresTestTimeout);

  it('seeds the Ontahí replica from accepted GitHub evidence without replacing newer state', async () => {
    const repository = 'Acme/Migration-Proof';
    const collectionId = 'atlas:github-evidence:acme/migration-proof';
    const frontier = '2026-09-02T01:00:00.000Z';
    const record = { id: 'github:acme/migration-proof#42', number: 42 };
    await pool.query(
      `INSERT INTO atlas_github_evidence_frontiers
         (repository_full_name, source_id, provider_updated_at) VALUES ($1, 'atlas', $2)`,
      [repository, frontier],
    );
    await pool.query(
      `INSERT INTO atlas_github_pull_request_evidence_replica
         (id, repository_full_name, number, source_id, provider_updated_at, payload_json)
       VALUES ($1, $2, 42, 'atlas', $3, $4)`,
      [record.id, repository, frontier, JSON.stringify(record)],
    );
    const migration = await readFile(
      path.join(process.cwd(), 'migrations/027-ontahi-github-evidence-replica.sql'),
      'utf8',
    );
    await pool.query(migration);
    const store = createPostgresReplicatedCollectionStorage({ pool });
    await expect(store.load(collectionId)).resolves.toEqual({
      revision: '1',
      snapshot: { frontier, records: [{ id: record.id, record }] },
    });
    const snapshot = { frontier: '2026-09-03T01:00:00.000Z', records: [] };
    await store.accept({ collectionId, expectedRevision: '1', snapshot });
    await pool.query(migration);
    await expect(store.load(collectionId)).resolves.toEqual({ revision: '2', snapshot });
  }, postgresTestTimeout);

  it('atomically persists and hydrates a parsed-record materialization checkpoint', async () => {
    const store = createAtlasParsedRecordMaterializationStore(pool);
    const scopeId = `projection:${randomUUID()}`;
    const checkpoint: AtlasParsedRecordMaterializationCheckpoint = {
      artifacts: [
        {
          artifactId: 'atlas://atlas/one@sha256:content#1',
          contentHash: 'content',
          materializerId: ATLAS_PARSED_RECORD_MATERIALIZER_ID,
          materializerVersion: ATLAS_PARSED_RECORD_MATERIALIZER_VERSION,
          payloadJson: '{"item":null,"plan":null,"relocationTarget":null}',
          sourcePath: 'atlas/items/one.md',
          sourceRecordIdentity: 'atlas://atlas/one',
        },
      ],
      dependencies: [
        { input: 'atlas/items/one.md', outputs: ['atlas://atlas/one'] },
        { input: 'atlas/items/removed.md', outputs: [] },
      ],
      scopeId,
      snapshot: {
        acceptance: {
          acceptedFrontier: 'artifacts:target',
          derivationId: ATLAS_PARSED_RECORD_MATERIALIZER_ID,
          materializerVersion: ATLAS_PARSED_RECORD_MATERIALIZER_VERSION,
          sourceFrontier: 'git:target',
        },
        state: { artifactIds: ['atlas://atlas/one@sha256:content#1'] },
      },
      updatedAt: '2026-11-21T00:00:00.000Z',
    };

    await expect(
      store.replace({ checkpoint, expectedSourceFrontier: null }),
    ).resolves.toEqual({ status: 'stored' });
    await expect(
      store.load({ derivationId: ATLAS_PARSED_RECORD_MATERIALIZER_ID, scopeId }),
    ).resolves.toEqual(checkpoint);
    await expect(
      store.replace({ checkpoint, expectedSourceFrontier: 'git:stale' }),
    ).resolves.toEqual({ currentSourceFrontier: 'git:target', status: 'conflict' });
  }, postgresTestTimeout);

  it('persists distinct physical records that share one semantic source URI', async () => {
    const store = createAtlasParsedRecordMaterializationStore(pool);
    const scopeId = `projection:${randomUUID()}`;
    const records = ['plans/README.md', 'plans/done/README.md', 'plans/research/README.md'].map(
      sourcePath =>
        normalizeAtlasSourceRecord({
          content: `# ${sourcePath}`,
          path: sourcePath,
          source: 'bookops',
        }),
    );
    const artifacts = records.map(record => {
      const artifact = parseAtlasSourceRecordArtifact(record);

      return {
        artifactId: artifact.artifactId,
        contentHash: artifact.contentHash,
        materializerId: artifact.materializerId,
        materializerVersion: artifact.materializerVersion,
        payloadJson: JSON.stringify({ item: null, plan: null, relocationTarget: null }),
        sourcePath: artifact.sourcePath,
        sourceRecordIdentity: artifact.sourceRecordIdentity,
      };
    });
    const checkpoint: AtlasParsedRecordMaterializationCheckpoint = {
      artifacts,
      dependencies: artifacts.map(artifact => ({
        input: artifact.sourceRecordIdentity,
        outputs: [artifact.sourceRecordIdentity],
      })),
      scopeId,
      snapshot: {
        acceptance: {
          acceptedFrontier: 'artifacts:readmes',
          derivationId: ATLAS_PARSED_RECORD_MATERIALIZER_ID,
          materializerVersion: ATLAS_PARSED_RECORD_MATERIALIZER_VERSION,
          sourceFrontier: 'git:readmes',
        },
        state: { artifactIds: artifacts.map(artifact => artifact.artifactId) },
      },
      updatedAt: '2026-11-23T22:00:00.000Z',
    };

    await expect(
      store.replace({ checkpoint, expectedSourceFrontier: null }),
    ).resolves.toEqual({ status: 'stored' });
    await expect(
      store.load({ derivationId: ATLAS_PARSED_RECORD_MATERIALIZER_ID, scopeId }),
    ).resolves.toEqual(checkpoint);
  }, postgresTestTimeout);

  it('backfills last activity and permits lifecycle-independent archive state', async () => {
    const legacySchema = `atlas_legacy_${randomUUID().replaceAll('-', '')}`;
    const legacyPool = new Pool({
      connectionString,
      max: 1,
      options: `-c search_path=${legacySchema}`,
    });
    const closedStreamId = randomUUID();
    const openStreamId = randomUUID();
    const userId = randomUUID();

    await adminPool.query(`CREATE SCHEMA ${legacySchema}`);

    try {
      await legacyPool.query(`
        CREATE TABLE atlas_execution_streams (
          id uuid PRIMARY KEY,
          user_id uuid NOT NULL,
          status text NOT NULL,
          opened_at timestamptz NOT NULL
        );
        CREATE TABLE atlas_execution_stream_activities (
          stream_id uuid NOT NULL,
          occurred_at timestamptz NOT NULL
        );
      `);
      await legacyPool.query(
        `INSERT INTO atlas_execution_streams (id, user_id, status, opened_at)
         VALUES ($1, $3, 'closed', '2026-09-01T00:00:00.000Z'),
                ($2, $3, 'open', '2026-09-02T00:00:00.000Z')`,
        [closedStreamId, openStreamId, userId],
      );
      await legacyPool.query(
        `INSERT INTO atlas_execution_stream_activities (stream_id, occurred_at)
         VALUES ($1, '2026-09-01T01:00:00.000Z'),
                ($1, '2026-09-01T03:00:00.000Z')`,
        [closedStreamId],
      );

      const migration = await readFile(
        path.resolve(process.cwd(), 'migrations/009-session-archive-and-last-activity.sql'),
        'utf8',
      );
      await legacyPool.query(migration);

      const result = await legacyPool.query<{
        archived_at: Date | null;
        id: string;
        last_activity_at: Date | null;
      }>(
        `SELECT id, archived_at, last_activity_at
         FROM atlas_execution_streams
         ORDER BY opened_at`,
      );
      expect(result.rows).toEqual([
        {
          id: closedStreamId,
          archived_at: null,
          last_activity_at: new Date('2026-09-01T03:00:00.000Z'),
        },
        { id: openStreamId, archived_at: null, last_activity_at: null },
      ]);
      await expect(
        legacyPool.query(
          'UPDATE atlas_execution_streams SET archived_at = now() WHERE id = $1',
          [openStreamId],
        ),
      ).resolves.toMatchObject({ rowCount: 1 });
    } finally {
      await legacyPool.end();
      await adminPool.query(`DROP SCHEMA ${legacySchema} CASCADE`);
    }
  }, postgresTestTimeout);

  it('persists one stable user identity and its GitHub repository credential', async () => {
    const configuration = readAtlasAuthConfiguration({
      ATLAS_AUTH_GITHUB_CLIENT_ID: 'github-client',
      ATLAS_AUTH_GITHUB_CLIENT_SECRET: 'github-secret',
      BETTER_AUTH_SECRET: 'a-high-entropy-secret-with-at-least-32-characters',
      BETTER_AUTH_URL: 'http://localhost:3000',
      DATABASE_URL: connectionString,
    });
    const auth = createAtlasAuth(configuration, pool);
    const context = await auth.$context;
    const created = await context.internalAdapter.createOAuthUser(
      {
        email: 'persistent-user@example.com',
        emailVerified: true,
        image: null,
        name: 'Persistent User',
      },
      {
        accessToken: 'repository-access-token',
        accessTokenExpiresAt: new Date('2026-09-04T00:00:00.000Z'),
        accountId: 'github-user-123',
        idToken: 'github-id-token',
        issuer: 'local:oauth:github',
        providerId: 'github',
        refreshToken: 'repository-refresh-token',
        refreshTokenExpiresAt: new Date('2026-10-03T00:00:00.000Z'),
      },
    );
    const session = await context.internalAdapter.createSession(created.user.id);

    expect(created.user.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    await expect(
      context.internalAdapter.findAccountOwnerByKey({
        accountId: 'github-user-123',
        issuer: 'local:oauth:github',
      }),
    ).resolves.toMatchObject({
      kind: 'owned',
      user: { id: created.user.id },
    });
    await expect(context.internalAdapter.findSession(session.token)).resolves.toMatchObject({
      user: { id: created.user.id },
    });
    await expect(
      pool.query(
        `SELECT access_token, refresh_token, id_token
         FROM atlas_auth_accounts
         WHERE id = $1`,
        [created.account.id],
      ),
    ).resolves.toMatchObject({
      rows: [{
        access_token: 'repository-access-token',
        id_token: 'github-id-token',
        refresh_token: 'repository-refresh-token',
      }],
    });
    await expect(atlas.getUserIdentity(created.user.id)).resolves.toEqual({
      id: created.user.id,
      name: 'Persistent User',
      email: 'persistent-user@example.com',
      emailVerified: true,
      image: null,
      accounts: [
        {
          id: created.account.id,
          issuer: 'local:oauth:github',
          accountId: 'github-user-123',
          providerId: 'github',
        },
      ],
    });
  }, postgresTestTimeout);

  it('lists dynamic Workspaces without letting later users claim the migrated Atlas Workspace', async () => {
    const owner = await pool.query<{ id: string }>(
      `SELECT id FROM atlas_auth_users WHERE email = 'persistent-user@example.com'`,
    );
    const ownerId = owner.rows[0]!.id;
    await backfillCanonicalAtlasWorkspaceOwner({ pool });
    const outsiderId = randomUUID();
    const otherWorkspaceId = randomUUID();
    await pool.query(
      `
        INSERT INTO atlas_auth_users (id, name, email, email_verified)
        VALUES ($1, 'Outside User', 'outside@example.com', true)
      `,
      [outsiderId],
    );
    const store = createAtlasWorkspaceAccessStore(pool);

    await expect(store.resolveForUser(ownerId)).resolves.toMatchObject({
      id: DEFAULT_ATLAS_WORKSPACE_ID,
      name: 'Atlas',
      role: 'owner',
      slug: 'atlas',
      visibility: 'private',
    });
    await expect(store.resolveAuthorityForUser(ownerId)).resolves.toEqual({
      id: DEFAULT_ATLAS_WORKSPACE_ID,
      role: 'owner',
    });
    await pool.query(
      `
        INSERT INTO atlas_workspaces (id, slug, name, visibility)
        VALUES ($1, 'other-workspace', 'Other Workspace', 'private')
      `,
      [otherWorkspaceId],
    );
    await pool.query(
      `
        INSERT INTO atlas_workspace_memberships (workspace_id, user_id, role, status)
        VALUES ($1, $2, 'viewer', 'active')
      `,
      [otherWorkspaceId, outsiderId],
    );
    await expect(store.resolveForUser(outsiderId)).resolves.toMatchObject({
      id: otherWorkspaceId,
      role: 'viewer',
      slug: 'other-workspace',
    });
    await expect(store.resolveForUser(outsiderId, 'atlas')).resolves.toBeNull();
    await expect(store.listForUser(outsiderId)).resolves.toMatchObject([
      { id: otherWorkspaceId, slug: 'other-workspace' },
    ]);
    await expect(
      pool.query(
        `SELECT count(*)::int AS count FROM atlas_workspace_memberships WHERE role = 'owner'`,
      ),
    ).resolves.toMatchObject({ rows: [{ count: 1 }] });
  }, postgresTestTimeout);

  it('reconciles repeatedly without duplicating the current graph', async () => {
    await expect(atlas.reconcile({ trigger: 'bootstrap' })).resolves.toMatchObject({
      duplicate: false,
      itemCount: 1,
      planCount: 2,
      evidenceBindingCount: 1,
    });
    const restartedAtlas = createAtlasPostgresApplication({ pool, loadProjection });
    const restarted = await restartedAtlas.reconcile({ trigger: 'rebuild' });
    expect(restarted).toMatchObject({
      duplicate: false,
      itemCount: 1,
      planCount: 2,
      evidenceBindingCount: 1,
    });

    const replay = await restartedAtlas.reconcile({ trigger: 'manual' });
    expect(replay).toMatchObject(restarted as object);

    const checkpointUse = await pool.query(
      `SELECT diagnostics_json::jsonb -> 'pullRequestEvidenceMaterialization' AS evidence,
              diagnostics_json::jsonb -> 'wouldSkipPublication' AS "wouldSkipPublication",
              diagnostics_json::jsonb ->> 'latestIdenticalObservationAt' AS "latestIdenticalObservationAt"
       FROM projection_revisions ORDER BY started_at DESC LIMIT 2`,
    );
    expect(checkpointUse.rows).toEqual([
      { evidence: { mode: 'reused', derivedPullRequestCount: 0 }, wouldSkipPublication: true, latestIdenticalObservationAt: expect.any(String) },
      { evidence: { mode: 'rebuilt', derivedPullRequestCount: 1 }, wouldSkipPublication: null, latestIdenticalObservationAt: null },
    ]);

    const counts = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM atlas_items) AS items,
        (SELECT count(*)::int FROM atlas_plans) AS plans,
        (SELECT count(*)::int FROM pull_requests) AS pull_requests,
        (SELECT count(*)::int FROM evidence_bindings) AS evidence_bindings
    `);
    expect(counts.rows[0]).toEqual({
      items: 1,
      plans: 2,
      pull_requests: 1,
      evidence_bindings: 1,
    });
    await expect(atlas.getProjectionSnapshot()).resolves.toMatchObject({
      nodes: expect.arrayContaining([
        expect.objectContaining({ id: 'atlas:atlas.persistence' }),
        expect.objectContaining({ id: 'plan:atlas://plans/116-persistence' }),
      ]),
      edges: expect.arrayContaining([expect.objectContaining({ kind: 'shaped-by' })]),
      evidence: [expect.objectContaining({ id: expect.stringContaining('github:') })],
    });
    await expect(atlas.getEvidence()).resolves.toHaveLength(1);
    await expect(atlas.getTopologyEdges()).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'shaped-by' })]),
    );

    evidenceAvailable = false;
    await expect(atlas.reconcile({ trigger: 'manual' })).resolves.toMatchObject({
      evidenceBindingCount: 1,
    });
    await expect(atlas.getEvidence()).resolves.toHaveLength(1);
    await expect(atlas.getProjectionSnapshot()).resolves.toMatchObject({
      evidence: [expect.objectContaining({ id: expect.stringContaining('github:') })],
    });
    await expect(
      pool.query('SELECT status FROM projection_revisions ORDER BY completed_at DESC LIMIT 1'),
    ).resolves.toMatchObject({ rows: [{ status: 'degraded' }] });
    evidenceAvailable = true;
  }, postgresTestTimeout);

  it('applies evidence changes only within successfully observed sources', async () => {
    const evidenceSchema = `atlas_evidence_${randomUUID().replaceAll('-', '')}`;
    const evidencePool = new Pool({
      connectionString,
      options: `-c search_path=${evidenceSchema}`,
    });
    const pullRequest = (number: number, repositoryFullName = 'javifernandes/atlas') => ({
      ...observedPullRequest,
      id: `github:${repositoryFullName}#${number}`,
      number,
      repositoryFullName,
    });
    const kept = pullRequest(21);
    const changed = pullRequest(22);
    const removed = pullRequest(23);
    const added = pullRequest(24);
    const failed = { ...pullRequest(25, 'acme/other'), sourceId: 'other' };
    let pullRequests = [kept, changed, removed, failed];
    let otherFailed = false;
    let step = 0;
    const loadBindings = async () =>
      (await evidencePool.query<{ id: string; pull_request_id: string; source_revision: string; row_version: string }>(
        'SELECT *, xmin::text AS row_version FROM evidence_bindings ORDER BY id',
      )).rows;

    const loadPullRequests = async () =>
      (await evidencePool.query<{ id: string; row_version: string; source_revision: string }>(
        'SELECT id, xmin::text AS row_version, source_revision FROM pull_requests ORDER BY id',
      )).rows;
    const loadPublishedSnapshot = async () =>
      (await evidencePool.query<{ snapshot: unknown }>(
        `SELECT snapshot_json::jsonb - 'generatedAt' AS snapshot
         FROM projection_revisions ORDER BY started_at DESC LIMIT 1`,
      )).rows[0]?.snapshot;

    try {
      await adminPool.query(`CREATE SCHEMA ${evidenceSchema}`);
      await runAtlasMigrations({ pool: evidencePool });
      const evidenceAtlas = createAtlasPostgresApplication({
        pool: evidencePool,
        loadProjection: async () => ({
          evidenceFailures: otherFailed
            ? [{ sourceId: 'other', repositoryFullName: 'acme/other', message: 'unavailable' }]
            : [],
          evidenceSourceIds: otherFailed ? ['atlas'] : ['atlas', 'other'],
          observedAt: new Date(Date.UTC(2026, 8, 2, 0, step++)).toISOString(),
          observedPullRequests: pullRequests,
          records,
          sourceRevisions,
        }),
      });
      const lifecycle: Array<{ bindingId: string; action: 'created' | 'deleted' }> = [];
      evidenceAtlas.application.events.subscribe(EvidenceBindingChanged, ({ occurrence }) => {
        lifecycle.push(occurrence.payload);
      });
      await evidenceAtlas.reconcile({ trigger: 'bootstrap' });
      const before = await loadBindings();
      const beforePullRequests = await loadPullRequests();
      const beforeSnapshot = await loadPublishedSnapshot();
      expect(before).toHaveLength(4);
      expect(lifecycle.map(event => event.action)).toEqual(Array(4).fill('created'));
      lifecycle.length = 0;

      otherFailed = true;
      pullRequests = [kept, { ...changed, mergeCommitSha: 'changed-revision' }, added];
      await evidencePool.query(`
        CREATE FUNCTION reject_evidence_insert() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'test evidence publication rollback'; END;
        $$;
        CREATE TRIGGER reject_evidence_insert BEFORE INSERT ON evidence_bindings
          FOR EACH ROW EXECUTE FUNCTION reject_evidence_insert();
      `);
      await expect(evidenceAtlas.reconcile({ trigger: 'manual' })).rejects.toThrow();
      expect(await loadBindings()).toEqual(before);
      expect(await loadPullRequests()).toEqual(beforePullRequests);
      expect(await loadPublishedSnapshot()).toEqual(beforeSnapshot);
      expect(lifecycle).toEqual([]);
      await evidencePool.query('DROP TRIGGER reject_evidence_insert ON evidence_bindings');

      await evidenceAtlas.reconcile({ trigger: 'manual' });
      const selective = await loadBindings();
      const selectivePullRequests = await loadPullRequests();
      expect(selectivePullRequests.find(row => row.id === kept.id))
        .toEqual(beforePullRequests.find(row => row.id === kept.id));
      expect(selectivePullRequests.find(row => row.id === changed.id)?.source_revision)
        .toBe('changed-revision');
      expect(selectivePullRequests.some(row => row.id === added.id)).toBe(true);
      expect(selective.map(row => row.pull_request_id)).toEqual([
        failed.id, kept.id, changed.id, added.id,
      ]);
      expect(selective.filter(row => [failed.id, kept.id].includes(row.pull_request_id)))
        .toEqual(before.filter(row => [failed.id, kept.id].includes(row.pull_request_id)));
      expect(selective.find(row => row.pull_request_id === changed.id)?.source_revision)
        .toBe('changed-revision');

      expect(lifecycle).toEqual([
        { action: 'deleted', bindingId: before.find(row => row.pull_request_id === removed.id)?.id },
        { action: 'created', bindingId: selective.find(row => row.pull_request_id === added.id)?.id },
      ]);
      lifecycle.length = 0;
      await evidenceAtlas.reconcile({ trigger: 'manual' });
      expect(lifecycle).toEqual([]);

      const selectiveSnapshot = await evidenceAtlas.getProjectionSnapshot();
      const selectivePublishedSnapshot = await loadPublishedSnapshot();
      expect(selectivePublishedSnapshot).toBeDefined();
      expect(selectiveSnapshot?.evidence).toHaveLength(4);
      await evidenceAtlas.reconcile({ trigger: 'rebuild' });
      const withoutRowVersion = (rows: Awaited<ReturnType<typeof loadBindings>>) =>
        rows.map(({ row_version: _version, ...row }) => row);
      expect(withoutRowVersion(await loadBindings())).toEqual(withoutRowVersion(selective));
      const rebuiltSnapshot = await evidenceAtlas.getProjectionSnapshot();
      expect(rebuiltSnapshot?.evidence).toEqual(selectiveSnapshot?.evidence);
      expect(await loadPublishedSnapshot()).toEqual(selectivePublishedSnapshot);
      expect(await loadPullRequests()).toEqual(selectivePullRequests);
      expect(lifecycle).toEqual([]);

      otherFailed = false;
      await evidenceAtlas.reconcile({ trigger: 'manual' });
      expect((await loadBindings()).map(row => row.pull_request_id)).toEqual([
        kept.id, changed.id, added.id,
      ]);
    } finally {
      await evidencePool.end();
      await adminPool.query(`DROP SCHEMA IF EXISTS ${evidenceSchema} CASCADE`);
    }
  }, postgresTestTimeout);

  it('reconciles EvidenceBinding after a Plan rename and matches a clean rebuild after incremental GitHub observation', async () => {
    const dependencySchema = `atlas_dependency_${randomUUID().replaceAll('-', '')}`;
    const dependencyPool = new Pool({ connectionString, options: `-c search_path=${dependencySchema}` });
    const rebuildSchema = `atlas_rebuild_${randomUUID().replaceAll('-', '')}`;
    const rebuildPool = new Pool({ connectionString, options: `-c search_path=${rebuildSchema}` });
    const frontier = '2026-09-02T01:00:00.000Z';
    const advancedFrontier = '2026-09-02T02:00:00.000Z';
    let includeNewPullRequest = false;
    const original = {
      number: observedPullRequest.number,
      title: observedPullRequest.title,
      body: 'Atlas-Implements: 116',
      html_url: observedPullRequest.url,
      merged_at: observedPullRequest.mergedAt,
      updated_at: frontier,
      merge_commit_sha: observedPullRequest.mergeCommitSha,
    };
    const added = {
      ...original,
      number: original.number + 1,
      title: 'New evidence for storage',
      html_url: `https://github.com/${observedPullRequest.repositoryFullName}/pull/${original.number + 1}`,
      merge_commit_sha: 'new-evidence',
      merged_at: advancedFrontier,
      updated_at: advancedFrontier,
    };
    const fetcher: typeof fetch = async () =>
      Response.json(includeNewPullRequest ? [added, original] : [original]);
    let renamed = false;
    let step = 0;
    const bindings = () => dependencyPool.query<{ id: string; plan_id: string }>(
      'SELECT id, plan_id FROM evidence_bindings ORDER BY id',
    );
    const publishedPullRequest = () => dependencyPool.query(
      'SELECT *, xmin::text AS row_version FROM pull_requests',
    );

    const createApplication = (database: Pool) =>
      createAtlasPostgresApplication({
        pool: database,
        loadProjection: async (_request, _baseline, _observer, activeStorage) => {
          const evidence = await loadAtlasPullRequestEvidenceObservation({
            activeStorage,
            fetcher,
            repoRoot: process.cwd(),
            sources: [{ sourceId: 'atlas', repositoryFullName: observedPullRequest.repositoryFullName }],
          });
          expect(evidence.failures).toEqual([]);
          expect(evidence.acceptedCollections[0]?.snapshot.frontier)
            .toBe(includeNewPullRequest ? advancedFrontier : frontier);
          return {
            acceptedPullRequestEvidence: evidence.acceptedCollections,
            evidenceFailures: evidence.failures,
            evidenceSourceIds: evidence.successfulSources.map(source => source.sourceId),
            observedAt: new Date(Date.UTC(2026, 8, 2, 0, step++)).toISOString(),
            observedPullRequests: [],
            records: renamed
              ? [{ ...sourceFiles[0]!, path: 'plans/current/116-storage.md' }, ...sourceFiles.slice(1)]
                  .map(normalizeAtlasSourceRecord)
              : records,
            sourceRevisions: renamed
              ? sourceRevisions.map(revision => ({ ...revision, id: 'atlas:markdown:renamed', revision: 'renamed' }))
              : sourceRevisions,
          };
        },
      });

    try {
      await adminPool.query(`CREATE SCHEMA ${dependencySchema}; CREATE SCHEMA ${rebuildSchema}`);
      await runAtlasMigrations({ pool: dependencyPool });
      const dependencyAtlas = createApplication(dependencyPool);
      await dependencyAtlas.reconcile({ trigger: 'bootstrap' });
      await expect(dependencyPool.query(
        "SELECT snapshot ->> 'frontier' AS frontier FROM ontahi_replicated_collections WHERE collection_id = $1",
        ['atlas:github-evidence:javifernandes/atlas'],
      )).resolves.toMatchObject({ rows: [{ frontier }] });
      const [oldBinding] = (await bindings()).rows;
      expect(oldBinding?.plan_id).toBe('plan:atlas://plans/116-persistence');
      const originalPullRequests = (await publishedPullRequest()).rows;
      expect(originalPullRequests).toHaveLength(1);

      const lifecycle: unknown[] = [];
      dependencyAtlas.application.events.subscribe(EvidenceBindingChanged, ({ occurrence }) => {
        lifecycle.push(occurrence.payload);
      });
      renamed = true;
      await dependencyAtlas.reconcile({ trigger: 'manual' });

      const [newBinding] = (await bindings()).rows;
      expect((await bindings()).rows).toHaveLength(1);
      expect(newBinding?.plan_id).toBe('plan:atlas://plans/116-storage');
      expect((await publishedPullRequest()).rows).toEqual(originalPullRequests);
      expect(lifecycle).toEqual([
        { action: 'deleted', bindingId: oldBinding?.id },
        { action: 'created', bindingId: newBinding?.id },
      ]);
      await expect(dependencyAtlas.getProjectionSnapshot()).resolves.toMatchObject({
        evidence: [expect.objectContaining({ targetNodeId: newBinding?.plan_id })],
      });
      await expect(dependencyPool.query(
        `SELECT diagnostics_json::jsonb -> 'pullRequestEvidenceMaterialization' AS evidence
         FROM projection_revisions ORDER BY started_at DESC LIMIT 1`,
      )).resolves.toMatchObject({
        rows: [{ evidence: { mode: 'rebuilt', derivedPullRequestCount: 1 } }],
      });

      lifecycle.length = 0;
      await dependencyAtlas.reconcile({ trigger: 'manual' });
      expect(lifecycle).toEqual([]);
      expect((await bindings()).rows).toEqual([newBinding]);

      includeNewPullRequest = true;
      await dependencyAtlas.reconcile({ trigger: 'manual' });
      await expect(dependencyPool.query(
        `SELECT diagnostics_json::jsonb -> 'pullRequestEvidenceMaterialization' AS evidence
         FROM projection_revisions ORDER BY started_at DESC LIMIT 1`,
      )).resolves.toMatchObject({
        rows: [{ evidence: { mode: 'incremental', derivedPullRequestCount: 1 } }],
      });
      expect((await bindings()).rows).toHaveLength(2);
      expect((await publishedPullRequest()).rows).toContainEqual(originalPullRequests[0]);

      // A separate schema prevents the reference rebuild from inheriting accepted inputs,
      // published rows, or materialization checkpoints from the incremental path.
      await runAtlasMigrations({ pool: rebuildPool });
      await createApplication(rebuildPool).reconcile({ trigger: 'rebuild' });
      for (const table of [
        'atlas_source_records', 'atlas_items', 'atlas_plans', 'atlas_plan_relation_bindings',
        'atlas_shaping_bindings', 'atlas_support_bindings', 'atlas_type_bindings',
        'pull_requests', 'evidence_bindings',
      ]) {
        const sql = `SELECT * FROM ${table} ORDER BY id`;
        expect((await dependencyPool.query(sql)).rows, table)
          .toEqual((await rebuildPool.query(sql)).rows);
      }
      const snapshotSql = `
        SELECT snapshot_json::jsonb - 'generatedAt' AS snapshot
        FROM projection_revisions ORDER BY started_at DESC LIMIT 1
      `;
      const incrementalSnapshot = (await dependencyPool.query(snapshotSql)).rows;
      expect(incrementalSnapshot).toHaveLength(1);
      expect(incrementalSnapshot).toEqual((await rebuildPool.query(snapshotSql)).rows);
    } finally {
      await dependencyPool.end();
      await rebuildPool.end();
      await adminPool.query(`DROP SCHEMA IF EXISTS ${dependencySchema}, ${rebuildSchema} CASCADE`);
    }
  }, postgresTestTimeout);

  it('rejects a delayed Plan reconciliation after a newer revision publishes its evidence', async () => {
    const raceSchema = `atlas_plan_race_${randomUUID().replaceAll('-', '')}`;
    const database = new Pool({ connectionString, options: `-c search_path=${raceSchema}` });
    const pullRequest: AtlasObservedPullRequest = {
      ...observedPullRequest,
      directives: [{ kind: 'implements', target: '116' }],
    };
    const baselineCaptured = Promise.withResolvers<AtlasProjectionSourceBaseline>();
    const releaseOlder = Promise.withResolvers<void>();
    const bindingRows = async () => (await database.query(
      'SELECT *, xmin::text AS row_version FROM evidence_bindings ORDER BY id',
    )).rows;
    const projectionRows = async () => (await database.query(
      'SELECT id, snapshot_json FROM projection_revisions ORDER BY started_at',
    )).rows;

    try {
      await adminPool.query(`CREATE SCHEMA ${raceSchema}`);
      await runAtlasMigrations({ pool: database });
      const publisher = createAtlasPostgresApplication({
        pool: database,
        loadProjection: async ({ webhook }, baseline) => {
          const evidence = {
            evidenceFailures: [],
            evidenceSourceIds: ['atlas'],
            observedPullRequests: [pullRequest],
          };
          if (!webhook || !('after' in webhook)) {
            return { ...evidence, observedAt: sourceRevisions[0]!.observedAt, records, sourceRevisions };
          }
          if (!baseline?.projectionRevisionId) throw new Error('Expected the persisted Plan baseline');

          const pause = webhook.after === 'older';
          // The delayed input has a later observation timestamp. Only the baseline guard can reject it.
          const observedAt = pause ? '2026-09-02T04:00:00.000Z' : '2026-09-02T03:00:00.000Z';
          const candidate = composeIncrementalSourceProjection({
            baseline,
            changedRecords: [
              { ...sourceFiles[0]!, path: `plans/current/116-${webhook.after}.md` },
              ...sourceFiles.slice(1),
            ].map(normalizeAtlasSourceRecord),
            changedSourceRevisions: [{
              ...sourceRevisions[0]!,
              id: `atlas:markdown:${webhook.after}`,
              revision: webhook.after,
              observedAt,
            }],
            observedAt,
            providerDeliveryId: webhook.deliveryId,
          });
          if (pause) {
            baselineCaptured.resolve(baseline);
            await releaseOlder.promise;
          }
          return {
            ...candidate,
            ...evidence,
            observedAt,
            incrementalBaselineProjectionRevisionId: baseline.projectionRevisionId,
          };
        },
      });
      await publisher.reconcile({ trigger: 'bootstrap' });
      const initialProjections = await projectionRows();
      expect(initialProjections).toHaveLength(1);
      const push = (after: string): AtlasRepositoryPushInput => ({
        before: sourceRevisions[0]!.revision,
        after,
        deliveryId: `plan-race-${after}`,
        installationId: '1234',
        repositoryFullName: pullRequest.repositoryFullName,
        ref: 'refs/heads/main',
      });
      const lifecycleEvents: unknown[] = [];
      publisher.application.events.subscribe(EvidenceBindingChanged, ({ occurrence }) => {
        lifecycleEvents.push(occurrence.payload);
      });

      const invokePush = (revision: string) =>
        publisher.application.invokeOperation(
          publisher.application.graph.entities.ProjectionRevision.domain.refreshAfterPush,
          push(revision),
        );
      const pending = invokePush('older');
      try {
        const captured = await Promise.race([baselineCaptured.promise, pending]);
        expect(captured).toMatchObject({ projectionRevisionId: initialProjections[0]?.id });
        const winner = await invokePush('newer');
        const bindings = await bindingRows();
        const projections = await projectionRows();
        expect(bindings).toEqual([
          expect.objectContaining({ plan_id: 'plan:atlas://plans/116-newer' }),
        ]);
        expect(projections).toHaveLength(2);
        expect(winner).toMatchObject({
          ok: true,
          value: { projectionRevisionId: projections.at(-1)?.id },
        });
        expect(JSON.parse(projections.at(-1)!.snapshot_json).evidence).toEqual([
          expect.objectContaining({ targetNodeId: 'plan:atlas://plans/116-newer' }),
        ]);

        const winnerEvents = [...lifecycleEvents];
        releaseOlder.resolve();
        await expect(pending).resolves.toMatchObject({
          ok: false,
          executed: true,
          failure: { reason: 'internal_error' },
        });
        expect(await bindingRows()).toEqual(bindings);
        expect(await projectionRows()).toEqual(projections);
        expect(lifecycleEvents).toEqual(winnerEvents);
      } finally {
        releaseOlder.resolve();
        await Promise.allSettled([pending]);
      }
    } finally {
      await database.end();
      await adminPool.query(`DROP SCHEMA IF EXISTS ${raceSchema} CASCADE`);
    }
  }, postgresTestTimeout);

  it('previews and recovers missing merge activity without regressing Session state', async () => {
    const catchUpSchema = `atlas_catch_up_${randomUUID().replaceAll('-', '')}`;
    const catchUpSince = '2026-09-02T01:00:00.000Z';
    const catchUpPool = new Pool({
      connectionString,
      max: 3,
      options: `-c search_path=${catchUpSchema}`,
    });
    const catchUpPullRequest: AtlasObservedPullRequest = {
      ...observedPullRequest,
      body: 'Atlas-Implements: atlas://plans/116-persistence',
      id: 'github:javifernandes/atlas#41',
      mergeCommitSha: 'merge-catch-up-41',
      mergedAt: '2026-09-02T01:00:00.000Z',
      number: 41,
      title: 'Recover historical persistence activity',
      url: 'https://github.com/javifernandes/atlas/pull/41',
    };
    const beforeCutoffPullRequest: AtlasObservedPullRequest = {
      ...catchUpPullRequest,
      id: 'github:javifernandes/atlas#40',
      mergeCommitSha: 'merge-catch-up-40',
      mergedAt: '2026-09-02T00:59:59.000Z',
      number: 40,
      title: 'Historical activity outside the recovery window',
      url: 'https://github.com/javifernandes/atlas/pull/40',
    };
    const missingAuthorPullRequest: AtlasObservedPullRequest = {
      ...catchUpPullRequest,
      authorProviderAccountId: null,
      id: 'github:javifernandes/atlas#43',
      mergeCommitSha: 'merge-catch-up-43',
      mergedAt: '2026-09-02T01:05:00.000Z',
      number: 43,
      title: 'Merge with no observable author',
      url: 'https://github.com/javifernandes/atlas/pull/43',
    };
    const unlinkedAuthorPullRequest: AtlasObservedPullRequest = {
      ...catchUpPullRequest,
      authorProviderAccountId: 'unlinked-github-user',
      id: 'github:javifernandes/atlas#44',
      mergeCommitSha: 'merge-catch-up-44',
      mergedAt: '2026-09-02T01:10:00.000Z',
      number: 44,
      title: 'Merge by an unlinked Atlas user',
      url: 'https://github.com/javifernandes/atlas/pull/44',
    };
    const unresolvedPlanPullRequest: AtlasObservedPullRequest = {
      ...catchUpPullRequest,
      body: 'Atlas-Implements: atlas://plans/999-missing',
      directives: [{ kind: 'implements', target: 'atlas://plans/999-missing' }],
      id: 'github:javifernandes/atlas#45',
      mergeCommitSha: 'merge-catch-up-45',
      mergedAt: '2026-09-02T01:15:00.000Z',
      number: 45,
      title: 'Merge for an unresolved Plan',
      url: 'https://github.com/javifernandes/atlas/pull/45',
    };
    const invalidSessionPullRequest: AtlasObservedPullRequest = {
      ...catchUpPullRequest,
      body: `Atlas-Implements: atlas://plans/116-persistence
Atlas-Session: not-a-session`,
      id: 'github:javifernandes/atlas#46',
      mergeCommitSha: 'merge-catch-up-46',
      mergedAt: '2026-09-02T01:20:00.000Z',
      number: 46,
      title: 'Merge with an invalid Session directive',
      url: 'https://github.com/javifernandes/atlas/pull/46',
    };
    const catchUpPullRequests = [
      beforeCutoffPullRequest,
      catchUpPullRequest,
      missingAuthorPullRequest,
      unlinkedAuthorPullRequest,
      unresolvedPlanPullRequest,
      invalidSessionPullRequest,
    ];

    await adminPool.query(`CREATE SCHEMA ${catchUpSchema}`);

    try {
      await runAtlasMigrations({ pool: catchUpPool });
      const catchUpAtlas = createAtlasPostgresApplication({
        pool: catchUpPool,
        loadProjection: async () => ({
          evidenceFailures: [],
          evidenceSourceIds: ['atlas'],
          observedAt: '2026-09-02T06:00:00.000Z',
          observedPullRequests: catchUpPullRequests,
          records,
          sourceRevisions,
        }),
      });
      const configuration = readAtlasAuthConfiguration({
        ATLAS_AUTH_GITHUB_CLIENT_ID: 'github-client',
        ATLAS_AUTH_GITHUB_CLIENT_SECRET: 'github-secret',
        BETTER_AUTH_SECRET: 'a-high-entropy-secret-with-at-least-32-characters',
        BETTER_AUTH_URL: 'http://localhost:3000',
        DATABASE_URL: connectionString,
      });
      const auth = createAtlasAuth(configuration, catchUpPool);
      const context = await auth.$context;
      const owner = await context.internalAdapter.createOAuthUser(
        {
          email: 'catch-up-owner@example.com',
          emailVerified: true,
          image: null,
          name: 'Catch-up Owner',
        },
        {
          accountId: 'github-user-123',
          issuer: 'local:oauth:github',
          providerId: 'github',
        },
      );
      const newerWebhook: AtlasMergedPullRequestInput = {
        authorProviderAccountId: 'github-user-123',
        authorLogin: 'javi',
        body: 'Atlas-Implements: atlas://plans/117-secondary',
        deliveryId: 'delivery-catch-up-42',
        installationId: '1234',
        mergeCommitSha: 'merge-catch-up-42',
        mergedAt: '2026-09-02T02:00:00.000Z',
        number: 42,
        repositoryFullName: 'javifernandes/atlas',
        title: 'Advance the active Session',
        url: 'https://github.com/javifernandes/atlas/pull/42',
      };

      await expect(
        catchUpAtlas.application.invokeOperation(
          catchUpAtlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
          newerWebhook,
        ),
      ).resolves.toMatchObject({ ok: true, value: { duplicate: false } });

      const [activeStream] = await catchUpAtlas.getExecutionStreams(owner.user.id);
      expect(activeStream).toMatchObject({
        currentFocusPlan: { id: 'plan:atlas://plans/117-secondary' },
        lastActivityAt: '2026-09-02T02:00:00.000Z',
      });
      await expect(
        withInvocationContext(
          { principal: { issuer: 'atlas', kind: 'user', subject: owner.user.id } },
          () =>
            catchUpAtlas.application.invokeOperation(
              catchUpAtlas.application.graph.entities.AtlasExecutionStream.domain.setArchived,
              { id: activeStream!.id, archived: true },
            ),
        ),
      ).resolves.toMatchObject({ ok: true, value: { archived: true } });

      await expect(catchUpAtlas.previewMergeCatchUp({ since: catchUpSince })).resolves.toEqual({
        alreadyRecorded: 0,
        candidates: [
          expect.objectContaining({
            action: 'append-to-session',
            id: catchUpPullRequest.id,
            planId: 'plan:atlas://plans/116-persistence',
            targetStreamId: activeStream!.id,
          }),
        ],
        eligiblePullRequests: 5,
        excludedBeforeSince: 1,
        observedPullRequests: 6,
        since: catchUpSince,
        skipped: [
          expect.objectContaining({ id: missingAuthorPullRequest.id, reason: 'missing-author' }),
          expect.objectContaining({
            id: unlinkedAuthorPullRequest.id,
            reason: 'unlinked-author',
          }),
          expect.objectContaining({ id: unresolvedPlanPullRequest.id, reason: 'unresolved-plan' }),
          expect.objectContaining({ id: invalidSessionPullRequest.id, reason: 'invalid-session' }),
        ],
        sourceFailures: [],
      });
      await expect(
        catchUpPool.query(
          'SELECT count(*)::int AS count FROM atlas_execution_stream_activities',
        ),
      ).resolves.toMatchObject({ rows: [{ count: 1 }] });

      await expect(
        catchUpAtlas.reconcile({ catchUpSince, trigger: 'catch-up' }),
      ).resolves.toMatchObject({
        duplicate: false,
      });
      const catchUpRevision = await catchUpPool.query<{ diagnostics_json: string }>(
        `SELECT diagnostics_json
         FROM projection_revisions
         WHERE trigger = 'catch-up'
         ORDER BY completed_at DESC
         LIMIT 1`,
      );
      expect(JSON.parse(catchUpRevision.rows[0]!.diagnostics_json)).toMatchObject({
        catchUpSince,
      });
      await expect(catchUpAtlas.previewMergeCatchUp({ since: catchUpSince })).resolves.toEqual({
        alreadyRecorded: 1,
        candidates: [],
        eligiblePullRequests: 5,
        excludedBeforeSince: 1,
        observedPullRequests: 6,
        since: catchUpSince,
        skipped: [
          expect.objectContaining({ id: missingAuthorPullRequest.id, reason: 'missing-author' }),
          expect.objectContaining({
            id: unlinkedAuthorPullRequest.id,
            reason: 'unlinked-author',
          }),
          expect.objectContaining({ id: unresolvedPlanPullRequest.id, reason: 'unresolved-plan' }),
          expect.objectContaining({ id: invalidSessionPullRequest.id, reason: 'invalid-session' }),
        ],
        sourceFailures: [],
      });

      const [recoveredStream] = await catchUpAtlas.getExecutionStreams(owner.user.id);
      expect(recoveredStream).toMatchObject({
        id: activeStream!.id,
        archivedAt: expect.any(String),
        currentFocusPlan: { id: 'plan:atlas://plans/117-secondary' },
        lastActivityAt: '2026-09-02T02:00:00.000Z',
        roots: expect.arrayContaining([
          expect.objectContaining({ id: 'plan:atlas://plans/116-persistence' }),
          expect.objectContaining({ id: 'plan:atlas://plans/117-secondary' }),
        ]),
        activities: [
          expect.objectContaining({ pullRequest: expect.objectContaining({ number: 42 }) }),
          expect.objectContaining({ pullRequest: expect.objectContaining({ number: 41 }) }),
        ],
      });

      await catchUpAtlas.reconcile({ catchUpSince, trigger: 'catch-up' });
      await expect(
        catchUpPool.query(
          'SELECT count(*)::int AS count FROM atlas_execution_stream_activities',
        ),
      ).resolves.toMatchObject({ rows: [{ count: 2 }] });
    } finally {
      await catchUpPool.end();
      await adminPool.query(`DROP SCHEMA ${catchUpSchema} CASCADE`);
      atlas = createAtlasPostgresApplication({ pool, loadProjection });
    }
  }, postgresTestTimeout);

  it('deduplicates a GitHub delivery durably', async () => {
    const configuration = readAtlasAuthConfiguration({
      ATLAS_AUTH_GITHUB_CLIENT_ID: 'github-client',
      ATLAS_AUTH_GITHUB_CLIENT_SECRET: 'github-secret',
      BETTER_AUTH_SECRET: 'a-high-entropy-secret-with-at-least-32-characters',
      BETTER_AUTH_URL: 'http://localhost:3000',
      DATABASE_URL: connectionString,
    });
    const auth = createAtlasAuth(configuration, pool);
    const context = await auth.$context;
    const streamOwner = await context.internalAdapter.createOAuthUser(
      {
        email: 'stream-owner@example.com',
        emailVerified: true,
        image: null,
        name: 'Stream Owner',
      },
      {
        accountId: 'stream-github-user-456',
        issuer: 'local:oauth:github',
        providerId: 'github',
      },
    );
    const webhook: AtlasMergedPullRequestInput = {
      authorProviderAccountId: 'stream-github-user-456',
      authorLogin: 'javi',
      body: `Atlas-Implements:
- atlas://plans/116-persistence
- atlas://plans/117-secondary`,
      deliveryId: 'delivery-116',
      installationId: '1234',
      mergeCommitSha: 'merge-14',
      mergedAt: '2026-09-02T01:00:00.000Z',
      number: 14,
      repositoryFullName: 'javifernandes/atlas',
      title: 'Persist Atlas',
      url: 'https://github.com/javifernandes/atlas/pull/14',
    };
    const invoke = () =>
      atlas.application.invokeOperation(
        atlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
        webhook,
      );
    const loadCallsBeforeDelivery = loadProjectionCalls;

    await expect(invoke()).resolves.toMatchObject({
      ok: true,
      value: { duplicate: false },
    });
    expect(loadProjectionCalls).toBe(loadCallsBeforeDelivery + 1);
    expect(projectionBaselines.at(-1)).toMatchObject({
      projectionRevisionId: expect.stringMatching(/^projection:/),
      records: expect.arrayContaining([
        expect.objectContaining({
          sourceId: 'atlas',
          sourcePath: 'plans/current/116-persistence.md',
          sourceRevision: 'test-revision',
        }),
      ]),
      sourceRevisions: [
        expect.objectContaining({
          repository: 'javifernandes/atlas',
          revision: 'test-revision',
          sourceId: 'atlas',
        }),
      ],
    });
    await expect(invoke()).resolves.toMatchObject({
      ok: true,
      value: { duplicate: true },
    });
    expect(loadProjectionCalls).toBe(loadCallsBeforeDelivery + 1);
    await expect(atlas.getExecutionStreams(streamOwner.user.id)).resolves.toEqual([
      expect.objectContaining({
        mode: 'implicit',
        status: 'open',
        title: 'Persistence',
        archivedAt: null,
        lastActivityAt: '2026-09-02T01:00:00.000Z',
        currentFocusPlan: expect.objectContaining({
          id: 'plan:atlas://plans/116-persistence',
        }),
        roots: expect.arrayContaining([
          expect.objectContaining({ id: 'plan:atlas://plans/116-persistence' }),
          expect.objectContaining({ id: 'plan:atlas://plans/117-secondary' }),
        ]),
        activities: [
          expect.objectContaining({
            kind: 'pull-request-merged',
            pullRequest: expect.objectContaining({ number: 14 }),
          }),
        ],
      }),
    ]);
    const identicalDelivery = await atlas.application.invokeOperation(
      atlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
      { ...webhook, deliveryId: 'delivery-116-identical-content' },
    );
    expect(identicalDelivery).toMatchObject({ ok: true, value: { duplicate: false } });
    const identicalDeliveries = await pool.query(
      `SELECT projection_revision_id, processed_at IS NOT NULL AS processed
         FROM webhook_deliveries WHERE id IN ('delivery-116', 'delivery-116-identical-content')`,
    );
    expect(identicalDeliveries.rows).toHaveLength(2);
    expect(identicalDeliveries.rows[0]).toEqual(identicalDeliveries.rows[1]);
    expect(identicalDeliveries.rows[0]).toMatchObject({ processed: true });
    const streamsAfterReplay = await atlas.getExecutionStreams(streamOwner.user.id);
    expect(streamsAfterReplay.flatMap(stream => stream.activities)).toHaveLength(1);

    const push: AtlasRepositoryPushInput = {
      after: 'push-revision',
      before: 'previous-revision',
      deliveryId: 'delivery-push-116',
      installationId: '1234',
      ref: 'refs/heads/main',
      repositoryFullName: 'javifernandes/atlas',
    };
    const invokePush = () =>
      atlas.application.invokeOperation(
        atlas.application.graph.entities.ProjectionRevision.domain.refreshAfterPush,
        push,
      );

    await expect(invokePush()).resolves.toMatchObject({
      ok: true,
      value: { duplicate: false },
    });
    await expect(invokePush()).resolves.toMatchObject({
      ok: true,
      value: { duplicate: true },
    });
    const counts = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM webhook_deliveries) AS deliveries,
        (SELECT count(*)::int FROM projection_revisions) AS projection_revisions
    `);
    expect(counts.rows[0]).toEqual({ deliveries: 3, projection_revisions: 5 });

    const secondLineageWebhook: AtlasMergedPullRequestInput = {
      ...webhook,
      body: 'Atlas-Implements: atlas://plans/117-secondary',
      deliveryId: 'delivery-117',
      mergeCommitSha: 'merge-15',
      mergedAt: '2026-09-02T02:00:00.000Z',
      number: 15,
      title: 'Implement a second lineage',
      url: 'https://github.com/javifernandes/atlas/pull/15',
    };
    await expect(
      atlas.application.invokeOperation(
        atlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
        secondLineageWebhook,
      ),
    ).resolves.toMatchObject({ ok: true, value: { duplicate: false } });

    const [openStream] = await atlas.getExecutionStreams(streamOwner.user.id);
    expect(openStream).toBeDefined();
    expect(openStream).toMatchObject({
      lastActivityAt: '2026-09-02T02:00:00.000Z',
      currentFocusPlan: { id: 'plan:atlas://plans/117-secondary' },
      roots: expect.arrayContaining([
        expect.objectContaining({ id: 'plan:atlas://plans/116-persistence' }),
        expect.objectContaining({ id: 'plan:atlas://plans/117-secondary' }),
      ]),
      activities: [
        expect.objectContaining({
          pullRequest: expect.objectContaining({ number: 15 }),
        }),
        expect.objectContaining({
          pullRequest: expect.objectContaining({ number: 14 }),
        }),
      ],
    });
    const invokeCloseAs = (userId: string) =>
      withInvocationContext(
        {
          principal: { issuer: 'atlas', kind: 'user', subject: userId },
        },
        () =>
          atlas.application.invokeOperation(
            atlas.application.graph.entities.AtlasExecutionStream.domain.close,
            { id: openStream!.id },
          ),
      );
    await expect(
      withInvocationContext({ principal: null }, () =>
        atlas.application.invokeOperation(
          atlas.application.graph.entities.AtlasExecutionStream.domain.close,
          { id: openStream!.id },
        ),
      ),
    ).resolves.toMatchObject({
      ok: false,
      kind: 'failed',
      failure: { reason: 'not_authenticated' },
    });
    await expect(
      invokeCloseAs(randomUUID()),
    ).resolves.toMatchObject({
      ok: false,
      kind: 'failed',
      failure: { reason: 'not_found' },
    });
    await expect(invokeCloseAs(streamOwner.user.id)).resolves.toMatchObject({
      ok: true,
      value: { closed: true },
    });

    const nextWebhook: AtlasMergedPullRequestInput = {
      ...webhook,
      deliveryId: 'delivery-118',
      mergeCommitSha: 'merge-16',
      mergedAt: '2026-09-02T03:00:00.000Z',
      number: 16,
      title: 'Continue Atlas persistence',
      url: 'https://github.com/javifernandes/atlas/pull/16',
    };
    await expect(
      atlas.application.invokeOperation(
        atlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
        nextWebhook,
      ),
    ).resolves.toMatchObject({ ok: true, value: { duplicate: false } });

    const streams = await atlas.getExecutionStreams(streamOwner.user.id);
    expect(streams).toHaveLength(2);
    expect(streams.filter(stream => stream.status === 'open')).toEqual([
      expect.objectContaining({
        lastActivityAt: '2026-09-02T03:00:00.000Z',
        activities: [
          expect.objectContaining({
            pullRequest: expect.objectContaining({ number: 16 }),
          }),
        ],
      }),
    ]);
    expect(streams.filter(stream => stream.status === 'closed')).toEqual([
      expect.objectContaining({
        lastActivityAt: '2026-09-02T02:00:00.000Z',
        activities: expect.arrayContaining([
          expect.objectContaining({
            pullRequest: expect.objectContaining({ number: 14 }),
          }),
          expect.objectContaining({
            pullRequest: expect.objectContaining({ number: 15 }),
          }),
        ]),
      }),
    ]);

    const unattributedWebhook: AtlasMergedPullRequestInput = {
      ...webhook,
      authorProviderAccountId: 'unknown-github-user',
      deliveryId: 'delivery-119',
      mergeCommitSha: 'merge-17',
      mergedAt: '2026-09-02T04:00:00.000Z',
      number: 17,
      title: 'Unknown actor work',
      url: 'https://github.com/javifernandes/atlas/pull/17',
    };
    const unresolvedPlanWebhook: AtlasMergedPullRequestInput = {
      ...webhook,
      body: 'Atlas-Implements: atlas://plans/999-missing',
      deliveryId: 'delivery-120',
      mergeCommitSha: 'merge-18',
      mergedAt: '2026-09-02T05:00:00.000Z',
      number: 18,
      title: 'Unresolved Plan work',
      url: 'https://github.com/javifernandes/atlas/pull/18',
    };

    for (const ignoredWebhook of [unattributedWebhook, unresolvedPlanWebhook]) {
      await expect(
        atlas.application.invokeOperation(
          atlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
          ignoredWebhook,
        ),
      ).resolves.toMatchObject({ ok: true, value: { duplicate: false } });
    }

    const outOfOrderWebhook: AtlasMergedPullRequestInput = {
      ...webhook,
      deliveryId: 'delivery-121',
      mergeCommitSha: 'merge-19',
      mergedAt: '2026-09-02T02:30:00.000Z',
      number: 19,
      title: 'Delayed activity delivery',
      url: 'https://github.com/javifernandes/atlas/pull/19',
    };
    await expect(
      atlas.application.invokeOperation(
        atlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
        outOfOrderWebhook,
      ),
    ).resolves.toMatchObject({ ok: true, value: { duplicate: false } });

    const unchangedStreams = await atlas.getExecutionStreams(streamOwner.user.id);
    expect(unchangedStreams).toHaveLength(2);
    expect(unchangedStreams.find(stream => stream.status === 'open')).toMatchObject({
      lastActivityAt: '2026-09-02T03:00:00.000Z',
    });
    expect(
      unchangedStreams.flatMap(stream => stream.activities).map(activity => activity.id),
    ).toHaveLength(4);

    const activeStream = unchangedStreams.find(stream => stream.status === 'open');
    const historicalStream = unchangedStreams.find(stream => stream.status === 'closed');
    const invokeSetArchived = (streamId: string, archived: boolean) =>
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: streamOwner.user.id } },
        () =>
          atlas.application.invokeOperation(
            atlas.application.graph.entities.AtlasExecutionStream.domain.setArchived,
            { id: streamId, archived },
          ),
      );

    await expect(invokeSetArchived(activeStream!.id, true)).resolves.toMatchObject({
      ok: true,
      value: { archived: true, archivedAt: expect.any(String) },
    });
    await expect(atlas.getExecutionStreams(streamOwner.user.id)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: activeStream!.id,
          archivedAt: expect.any(String),
          status: 'open',
        }),
      ]),
    );
    await expect(invokeSetArchived(historicalStream!.id, true)).resolves.toMatchObject({
      ok: true,
      value: { archived: true, archivedAt: expect.any(String) },
    });
    await expect(atlas.getExecutionStreams(streamOwner.user.id)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: historicalStream!.id,
          archivedAt: expect.any(String),
          status: 'closed',
        }),
      ]),
    );
    await expect(invokeSetArchived(historicalStream!.id, false)).resolves.toMatchObject({
      ok: true,
      value: { archived: false, archivedAt: null },
    });
  }, postgresTestTimeout);

  it('converges push and merge in either order and ignores duplicate deliveries', async () => {
    const mergeRevision = 'complementary-merge';
    const push: AtlasRepositoryPushInput = {
      after: mergeRevision,
      before: sourceRevisions[0]!.revision,
      deliveryId: 'complementary-push',
      installationId: '1234',
      ref: 'refs/heads/main',
      repositoryFullName: observedPullRequest.repositoryFullName,
    };
    const merge: AtlasMergedPullRequestInput = {
      authorProviderAccountId: 'complementary-author',
      authorLogin: 'complementary-owner',
      body: 'Atlas-Implements: atlas://plans/116-persistence',
      deliveryId: 'complementary-merge',
      installationId: push.installationId,
      mergeCommitSha: mergeRevision,
      mergedAt: '2026-09-02T01:00:00.000Z',
      number: 201,
      repositoryFullName: push.repositoryFullName,
      title: 'Merge while the GitHub list is behind',
      url: 'https://github.com/javifernandes/atlas/pull/201',
    };
    const runOrder = async (order: readonly ('push' | 'merge')[]) => {
      const schema = `atlas_webhook_order_${randomUUID().replaceAll('-', '')}`;
      const database = new Pool({ connectionString, options: `-c search_path=${schema}` });
      const lifecycle: unknown[] = [];
      const fetcher = vi.fn<typeof fetch>(async () => Response.json([]));
      let sequence = 0;
      try {
        await adminPool.query(`CREATE SCHEMA ${schema}`);
        await runAtlasMigrations({ pool: database });
        const configuration = readAtlasAuthConfiguration({
          ATLAS_AUTH_GITHUB_CLIENT_ID: 'github-client',
          ATLAS_AUTH_GITHUB_CLIENT_SECRET: 'github-secret',
          BETTER_AUTH_SECRET: 'a-high-entropy-secret-with-at-least-32-characters',
          BETTER_AUTH_URL: 'http://localhost:3000',
          DATABASE_URL: connectionString,
        });
        const { internalAdapter } = await createAtlasAuth(configuration, database).$context;
        const owner = await internalAdapter.createOAuthUser({
          email: 'complementary-owner@example.com',
          emailVerified: true,
          image: null,
          name: 'Complementary Owner',
        }, {
          accountId: merge.authorProviderAccountId!,
          issuer: 'local:oauth:github',
          providerId: 'github',
        });
        const application = createAtlasPostgresApplication({
          pool: database,
          loadProjection: async ({ webhook }, _baseline, _observer, activeStorage) => {
            // GitHub's list still does not show the merged PR, even after both deliveries.
            const evidence = await loadAtlasPullRequestEvidenceObservation({
              activeStorage,
              fetcher,
              mergedPullRequest: webhook && 'number' in webhook ? webhook : undefined,
              repoRoot: process.cwd(),
              sources: [{ sourceId: 'atlas', repositoryFullName: push.repositoryFullName }],
            });
            const observedAt = new Date(Date.UTC(2026, 8, 2, 2, sequence++)).toISOString();
            return {
              acceptedPullRequestEvidence: evidence.acceptedCollections,
              evidenceFailures: evidence.failures,
              evidenceSourceIds: evidence.successfulSources.map(source => source.sourceId),
              mergeEvidenceHandled: evidence.mergeEvidenceHandled,
              observedAt,
              observedPullRequests: evidence.pullRequests,
              records,
              sourceRevisions: webhook
                ? [{ ...sourceRevisions[0]!, id: `atlas:markdown:${mergeRevision}`, revision: mergeRevision }]
                : sourceRevisions,
            };
          },
        });
        await application.reconcile({ trigger: 'bootstrap' });
        application.application.events.subscribe(EvidenceBindingChanged, ({ occurrence }) => {
          lifecycle.push(occurrence.payload);
        });
        const invoke = (signal: 'push' | 'merge') => signal === 'push'
          ? application.application.invokeOperation(
              application.application.graph.entities.ProjectionRevision.domain.refreshAfterPush, push,
            )
          : application.application.invokeOperation(
              application.application.graph.entities.PullRequest.domain.refreshAfterMerge, merge,
            );

        for (const signal of order) {
          await expect(invoke(signal)).resolves.toMatchObject({ ok: true, value: { duplicate: false } });
        }
        const readRows = async (table: 'pull_requests' | 'evidence_bindings' | 'projection_revisions') =>
          (await database.query(`SELECT * FROM ${table} ORDER BY id`)).rows;
        const pullRequests = await readRows('pull_requests');
        const bindings = await readRows('evidence_bindings');
        const published = await readRows('projection_revisions');
        expect(pullRequests).toEqual([expect.objectContaining({ number: merge.number })]);
        expect(bindings).toEqual([
          expect.objectContaining({ plan_id: 'plan:atlas://plans/116-persistence' }),
        ]);
        expect(lifecycle).toEqual([{ action: 'created', bindingId: bindings[0]?.id }]);
        expect(fetcher).toHaveBeenCalledTimes(3);

        for (const signal of order) {
          await expect(invoke(signal)).resolves.toMatchObject({ ok: true, value: { duplicate: true } });
        }
        expect(fetcher).toHaveBeenCalledTimes(3);
        expect(await readRows('pull_requests')).toEqual(pullRequests);
        expect(await readRows('evidence_bindings')).toEqual(bindings);
        expect(await readRows('projection_revisions')).toEqual(published);
        expect(lifecycle).toHaveLength(1);
        await expect(database.query(
          'SELECT id, processed_at IS NOT NULL AS processed FROM webhook_deliveries ORDER BY id',
        )).resolves.toMatchObject({
          rows: [{ id: merge.deliveryId, processed: true }, { id: push.deliveryId, processed: true }],
        });
        await expect(application.getExecutionStreams(owner.user.id)).resolves.toEqual([
          expect.objectContaining({
            activities: [expect.objectContaining({
              pullRequest: expect.objectContaining({ number: merge.number }),
            })],
          }),
        ]);
        const result = await database.query(
          `SELECT snapshot_json::jsonb - 'generatedAt' AS snapshot
           FROM projection_revisions ORDER BY started_at DESC LIMIT 1`,
        );
        return { bindings, pullRequests, snapshot: result.rows[0]?.snapshot, lifecycle };
      } finally {
        await database.end();
        await adminPool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      }
    };
    const pushFirst = await runOrder(['push', 'merge']);
    const mergeFirst = await runOrder(['merge', 'push']);
    expect(pushFirst.snapshot.evidence).toEqual([
      expect.objectContaining({ targetNodeId: 'plan:atlas://plans/116-persistence' }),
    ]);
    expect(mergeFirst).toEqual(pushFirst);
  }, postgresTestTimeout);

  it('fans a matching GitHub delivery into an idempotent Workspace import', async () => {
    await pool.query(
      `UPDATE atlas_workspace_sources
       SET provider_installation_id = 'workspace-installation'
       WHERE workspace_id = $1 AND source_id = 'atlas'`,
      [DEFAULT_ATLAS_WORKSPACE_ID],
    );
    let workspaceReconciliations = 0;
    const workspaceAtlas = createAtlasPostgresApplication({
      pool,
      loadProjection,
      reconcileWorkspaceSources: async () => {
        workspaceReconciliations += 1;
        return {
          observedAt: '2026-11-07T00:00:00.000Z',
          snapshot: buildPlanWorkstreamSnapshotFromFiles(
            sourceFiles.filter(file => file.path.startsWith('plans/')),
            sourceFiles.filter(file => file.path.startsWith('atlas/items/')),
          ),
          sourceRevisionSetHash: 'workspace-revision-set',
          sourceRevisions,
        };
      },
    });
    const push: AtlasRepositoryPushInput = {
      after: 'workspace-push-revision',
      before: 'workspace-previous-revision',
      deliveryId: 'workspace-delivery-push',
      installationId: 'workspace-installation',
      ref: 'refs/heads/main',
      repositoryFullName: 'JAVIFERNANDES/ATLAS',
    };
    const invoke = () => workspaceAtlas.application.invokeOperation(
      workspaceAtlas.application.graph.entities.ProjectionRevision.domain.refreshAfterPush,
      push,
    );

    await expect(invoke()).resolves.toMatchObject({
      ok: true,
      value: { duplicate: false },
    });
    await expect(invoke()).resolves.toMatchObject({
      ok: true,
      value: { duplicate: true },
    });
    expect(workspaceReconciliations).toBe(1);

    const imports = await pool.query(
      `SELECT trigger, provider_delivery_id, trigger_revision, status
       FROM atlas_workspace_source_imports
       WHERE workspace_id = $1 AND provider_delivery_id = $2`,
      [DEFAULT_ATLAS_WORKSPACE_ID, push.deliveryId],
    );
    expect(imports.rows).toEqual([{
      trigger: 'push',
      provider_delivery_id: push.deliveryId,
      trigger_revision: push.after,
      status: 'completed',
    }]);
    const pullRequest: AtlasMergedPullRequestInput = {
      authorAvatarUrl: 'https://avatars.githubusercontent.com/u/101',
      authorProviderAccountId: '101',
      authorLogin: 'javi',
      body: null,
      deliveryId: 'workspace-delivery-pull-request',
      installationId: push.installationId,
      mergeCommitSha: 'workspace-pull-request-revision',
      mergedAt: '2026-11-07T00:00:00.000Z',
      number: 42,
      repositoryFullName: push.repositoryFullName,
      title: 'Improve workspace history',
      url: 'https://github.com/javifernandes/atlas/pull/42',
    };
    await expect(workspaceAtlas.application.invokeOperation(
      workspaceAtlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
      pullRequest,
    )).resolves.toMatchObject({ ok: true, value: { duplicate: false } });
    await expect(pool.query(
      `SELECT pull_request_title, pull_request_author_avatar_url
       FROM atlas_workspace_source_imports
       WHERE workspace_id = $1 AND provider_delivery_id = $2`,
      [DEFAULT_ATLAS_WORKSPACE_ID, pullRequest.deliveryId],
    )).resolves.toMatchObject({ rows: [{
      pull_request_title: pullRequest.title,
      pull_request_author_avatar_url: pullRequest.authorAvatarUrl,
    }] });

    await expect(
      workspaceAtlas.getWorkspaceProjectionSnapshot(DEFAULT_ATLAS_WORKSPACE_ID),
    ).resolves.toMatchObject({ nodes: expect.any(Array) });
    const pageSnapshot = await workspaceAtlas.getWorkspacePageProjectionSnapshot(
      DEFAULT_ATLAS_WORKSPACE_ID,
    );
    expect(pageSnapshot).toMatchObject({ nodes: expect.any(Array) });
    expect(JSON.stringify(pageSnapshot)).not.toContain('"markdown"');
  }, postgresTestTimeout);

  it('forks exact Plan roots and routes explicit Session activity without fallback', async () => {
    const configuration = readAtlasAuthConfiguration({
      ATLAS_AUTH_GITHUB_CLIENT_ID: 'github-client',
      ATLAS_AUTH_GITHUB_CLIENT_SECRET: 'github-secret',
      BETTER_AUTH_SECRET: 'a-high-entropy-secret-with-at-least-32-characters',
      BETTER_AUTH_URL: 'http://localhost:3000',
      DATABASE_URL: connectionString,
    });
    const auth = createAtlasAuth(configuration, pool);
    const context = await auth.$context;
    const owner = await context.internalAdapter.createOAuthUser(
      {
        email: 'explicit-session-owner@example.com',
        emailVerified: true,
        image: null,
        name: 'Explicit Session Owner',
      },
      {
        accountId: 'explicit-session-github-user',
        issuer: 'local:oauth:github',
        providerId: 'github',
      },
    );
    const otherAuthor = await context.internalAdapter.createOAuthUser(
      {
        email: 'other-session-author@example.com',
        emailVerified: true,
        image: null,
        name: 'Other Session Author',
      },
      {
        accountId: 'other-session-github-user',
        issuer: 'local:oauth:github',
        providerId: 'github',
      },
    );
    const webhook = (input: {
      authorProviderAccountId?: string;
      body: string;
      number: number;
    }): AtlasMergedPullRequestInput => ({
      authorProviderAccountId:
        input.authorProviderAccountId ?? 'explicit-session-github-user',
      authorLogin: 'session-owner',
      body: input.body,
      deliveryId: `delivery-explicit-${input.number}`,
      installationId: '1234',
      mergeCommitSha: `merge-explicit-${input.number}`,
      mergedAt: new Date(Date.UTC(2026, 8, 2, 6, input.number)).toISOString(),
      number: input.number,
      repositoryFullName: 'javifernandes/atlas',
      title: `Explicit Session work ${input.number}`,
      url: `https://github.com/javifernandes/atlas/pull/${input.number}`,
    });
    const merge = (input: AtlasMergedPullRequestInput) =>
      atlas.application.invokeOperation(
        atlas.application.graph.entities.PullRequest.domain.refreshAfterMerge,
        input,
      );

    await expect(
      merge(
        webhook({
          body: `Atlas-Implements:
- atlas://plans/116-persistence
- atlas://plans/117-secondary`,
          number: 30,
        }),
      ),
    ).resolves.toMatchObject({ ok: true });

    const [sourceStream] = await atlas.getExecutionStreams(owner.user.id);
    expect(sourceStream).toMatchObject({ mode: 'implicit', status: 'open' });

    const forkResult = await withInvocationContext(
      { principal: { issuer: 'atlas', kind: 'user', subject: owner.user.id } },
      () =>
        atlas.application.invokeOperation(
          atlas.application.graph.entities.AtlasExecutionStream.domain.fork,
          {
            sourceStreamId: sourceStream!.id,
            title: 'Secondary lineage',
            planIds: ['plan:atlas://plans/117-secondary'],
          },
        ),
    );
    if (
      !forkResult.ok ||
      !forkResult.value ||
      typeof forkResult.value !== 'object' ||
      !('id' in forkResult.value) ||
      typeof forkResult.value.id !== 'string'
    ) {
      throw new Error(`Expected Session fork to succeed: ${JSON.stringify(forkResult)}`);
    }
    expect(forkResult).toMatchObject({
      ok: true,
      value: {
        forkedFromStreamId: sourceStream!.id,
        rootPlanIds: ['plan:atlas://plans/117-secondary'],
        title: 'Secondary lineage',
      },
    });

    const explicitStreamId = forkResult.value.id;
    await expect(atlas.getExecutionStreams(owner.user.id)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: explicitStreamId,
          mode: 'explicit',
          status: 'open',
          forkedFromStream: {
            id: sourceStream!.id,
            title: sourceStream!.title,
          },
          roots: [
            expect.objectContaining({ id: 'plan:atlas://plans/117-secondary' }),
          ],
          activities: [],
        }),
      ]),
    );

    await expect(
      merge(
        webhook({
          body: `Atlas-Implements: atlas://plans/116-persistence
Atlas-Session: ${explicitStreamId}`,
          number: 31,
        }),
      ),
    ).resolves.toMatchObject({ ok: true });

    const routedStreams = await atlas.getExecutionStreams(owner.user.id);
    const explicitStream = routedStreams.find(stream => stream.id === explicitStreamId);
    const implicitStream = routedStreams.find(stream => stream.id === sourceStream!.id);
    expect(explicitStream).toMatchObject({
      roots: [expect.objectContaining({ id: 'plan:atlas://plans/117-secondary' })],
      activities: [
        expect.objectContaining({
          attribution: 'explicit-directive',
          pullRequest: expect.objectContaining({ number: 31 }),
        }),
      ],
    });
    expect(implicitStream?.activities).toEqual([
      expect.objectContaining({ pullRequest: expect.objectContaining({ number: 30 }) }),
    ]);

    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: owner.user.id } },
        () =>
          atlas.application.invokeOperation(
            atlas.application.graph.entities.AtlasExecutionStream.domain.fork,
            {
              sourceStreamId: explicitStreamId,
              title: 'Persistence continuation',
              planIds: ['plan:atlas://plans/116-persistence'],
            },
          ),
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: {
        forkedFromStreamId: explicitStreamId,
        rootPlanIds: ['plan:atlas://plans/116-persistence'],
      },
    });

    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: owner.user.id } },
        () =>
          atlas.application.invokeOperation(
            atlas.application.graph.entities.AtlasExecutionStream.domain.setArchived,
            { id: explicitStreamId, archived: true },
          ),
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: { archived: true, archivedAt: expect.any(String) },
    });
    await expect(
      merge(
        webhook({
          body: `Atlas-Implements: atlas://plans/117-secondary
Atlas-Session: ${explicitStreamId}`,
          number: 36,
        }),
      ),
    ).resolves.toMatchObject({ ok: true });
    expect(
      (await atlas.getExecutionStreams(owner.user.id)).find(
        stream => stream.id === explicitStreamId,
      ),
    ).toMatchObject({
      archivedAt: null,
      status: 'open',
      activities: expect.arrayContaining([
        expect.objectContaining({
          attribution: 'explicit-directive',
          pullRequest: expect.objectContaining({ number: 36 }),
        }),
      ]),
    });

    const unroutedWebhooks = [
      webhook({
        body: `Atlas-Implements: atlas://plans/116-persistence
Atlas-Session: ${randomUUID()}`,
        number: 32,
      }),
      webhook({
        body: `Atlas-Implements: atlas://plans/116-persistence
Atlas-Session: not-a-session`,
        number: 33,
      }),
      webhook({
        authorProviderAccountId: 'other-session-github-user',
        body: `Atlas-Implements: atlas://plans/116-persistence
Atlas-Session: ${explicitStreamId}`,
        number: 34,
      }),
    ];

    for (const unroutedWebhook of unroutedWebhooks) {
      await expect(merge(unroutedWebhook)).resolves.toMatchObject({ ok: true });
    }

    await expect(atlas.getExecutionStreams(otherAuthor.user.id)).resolves.toEqual([]);
    const unchangedStreams = await atlas.getExecutionStreams(owner.user.id);
    expect(unchangedStreams.flatMap(stream => stream.activities)).toHaveLength(3);

    await withInvocationContext(
      { principal: { issuer: 'atlas', kind: 'user', subject: owner.user.id } },
      () =>
        atlas.application.invokeOperation(
          atlas.application.graph.entities.AtlasExecutionStream.domain.close,
          { id: explicitStreamId },
        ),
    );
    await expect(
      merge(
        webhook({
          body: `Atlas-Implements: atlas://plans/117-secondary
Atlas-Session: ${explicitStreamId}`,
          number: 35,
        }),
      ),
    ).resolves.toMatchObject({ ok: true });
    const finalStreams = await atlas.getExecutionStreams(owner.user.id);
    expect(finalStreams.flatMap(stream => stream.activities)).toHaveLength(3);
  }, postgresTestTimeout);

  it('fences an older observation after accepting an identical replay', async () => {
    let loadCount = 0;
    let announceOlderLoad!: () => void;
    let releaseOlderLoad!: () => void;
    const olderLoadStarted = new Promise<void>(resolve => {
      announceOlderLoad = resolve;
    });
    const olderLoadGate = new Promise<void>(resolve => {
      releaseOlderLoad = resolve;
    });
    const projection = (title: string, revision: string, observedAt: string) => ({
      evidenceFailures: [],
      evidenceSourceIds: ['atlas'],
      observedAt,
      observedPullRequests: [observedPullRequest],
      records: sourceFiles
        .map(file =>
          file.path === 'atlas/items/persistence.md'
            ? {
                ...file,
                content: file.content.replace('Atlas Persistence', title),
              }
            : file,
        )
        .map(normalizeAtlasSourceRecord),
      sourceRevisions: [
        {
          ...sourceRevisions[0]!,
          id: `atlas:markdown:${revision}`,
          revision,
          observedAt,
        },
      ],
    });
    const racingAtlas = createAtlasPostgresApplication({
      pool,
      loadProjection: async () => {
        loadCount += 1;
        if (loadCount === 2) {
          announceOlderLoad();
          await olderLoadGate;
          return projection(
            'Older Atlas Persistence',
            'older-revision',
            '2026-09-02T03:45:00.000Z',
          );
        }

        return projection(
          'Newer Atlas Persistence',
          'newer-revision',
          loadCount === 1 ? '2026-09-02T03:30:00.000Z' : '2026-09-02T04:00:00.000Z',
        );
      },
    });
    const before = await pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM projection_revisions',
    );
    const initial = await racingAtlas.reconcile({ trigger: 'manual' });
    const older = racingAtlas.reconcile({ trigger: 'manual' });
    await olderLoadStarted;
    const replay = await racingAtlas.reconcile({ trigger: 'manual' });
    releaseOlderLoad();
    expect(replay).toEqual(initial);
    await expect(older).resolves.toMatchObject({ duplicate: false });

    await expect(racingAtlas.getProjectionSnapshot()).resolves.toMatchObject({
      nodes: expect.arrayContaining([
        expect.objectContaining({
          id: 'atlas:atlas.persistence',
          title: 'Newer Atlas Persistence',
        }),
      ]),
    });
    const after = await pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM projection_revisions',
    );
    expect(after.rows[0]!.count).toBe(before.rows[0]!.count + 1);
  }, postgresTestTimeout);

  it('removes only identities absent from the current source inventory', async () => {
    const productFile = {
      path: 'plans/current/200-product.md',
      source: 'product',
      content: '# 200. Product Plan\n\nStatus: current\n\n[Persistence](atlas://plans/116-persistence)\n',
    };
    let includeProduct = true;
    let revision = 5;
    let sourceVersion = 5;
    let editPlan = false;
    const queryObservations: AtlasPostgresQueryObservation[] = [];
    const inventoryAtlas = createAtlasPostgresApplication({
      pool,
      observePostgresQueries: true,
      onPostgresQuery: observation => queryObservations.push(observation),
      loadProjection: async () => {
        const observedAt = `2026-09-02T0${revision}:00:00.000Z`;
        const projection = {
          evidenceFailures: [],
          evidenceSourceIds: ['atlas'],
          observedAt,
          observedPullRequests: [observedPullRequest],
          records: [...sourceFiles, ...(includeProduct ? [productFile] : [])].map(file =>
            normalizeAtlasSourceRecord(
              editPlan && file.path === 'plans/current/116-persistence.md'
                ? {
                    ...file,
                    content: file.content + '\nSelective publication fixture. [Secondary](./117-secondary.md)\n',
                  }
                : file.path === 'plans/current/117-secondary.md'
                  ? { ...file, content: file.content + '\n[Persistence](./116-persistence.md)\n' }
                  : file,
            ),
          ),
          sourceRevisions: [
            {
              ...sourceRevisions[0]!,
              id: `atlas:markdown:inventory-${sourceVersion}`,
              revision: `inventory-${sourceVersion}`,
              observedAt,
            },
            ...(includeProduct
              ? [
                  {
                    id: `product:markdown:inventory-${sourceVersion}`,
                    sourceId: 'product',
                    repository: 'acme/product',
                    authority: 'markdown' as const,
                    revision: `inventory-${sourceVersion}`,
                    revisionKind: 'git' as const,
                    observedAt,
                  },
                ]
              : []),
          ],
        };
        revision += 1;
        return projection;
      },
    });

    await inventoryAtlas.reconcile({ trigger: 'manual' });
    await expect(
      pool.query(
        'SELECT source_id, count(*)::int AS count FROM atlas_plans GROUP BY source_id ORDER BY source_id',
      ),
    ).resolves.toMatchObject({
      rows: [
        { source_id: 'atlas', count: 2 },
        { source_id: 'product', count: 1 },
      ],
    });

    const loadSourceRecords = async () =>
      (await pool.query<{ id: string; row_version: string; content: string; source_revision_id: string }>(
        `SELECT *, xmin::text AS row_version FROM atlas_source_records ORDER BY id`,
      )).rows;
    const loadPlanRelations = async () =>
      (await pool.query<{ id: string; row_version: string; source_revision_id: string }>(
        'SELECT *, xmin::text AS row_version FROM atlas_plan_relation_bindings ORDER BY id',
      )).rows;
    const beforeRelations = await loadPlanRelations();
    expect(beforeRelations).toHaveLength(2);

    const before = await loadSourceRecords();
    expect(before.some(record => record.id.includes('200-product.md'))).toBe(true);

    includeProduct = false;
    editPlan = true;
    queryObservations.length = 0;
    await inventoryAtlas.reconcile({ trigger: 'manual' });
    expect(
      queryObservations.filter(
        observation =>
          observation.statement === 'select' &&
          observation.table === 'atlas_source_records',
      ),
    ).toEqual([expect.objectContaining({ rowCount: before.length })]);
    const incrementalRecords = await loadSourceRecords();
    const relationDelete = queryObservations.findIndex(
      query => query.table === 'atlas_plan_relation_bindings' && query.statement === 'delete',
    );
    const planDelete = queryObservations.findIndex(
      query => query.table === 'atlas_plans' && query.statement === 'delete',
    );
    const relationPut = queryObservations.findIndex(
      query => query.table === 'atlas_plan_relation_bindings' && query.statement === 'insert',
    );
    expect(relationDelete).toBeGreaterThanOrEqual(0);
    expect(planDelete).toBeGreaterThan(relationDelete);
    expect(relationPut).toBeGreaterThan(planDelete);

    const incrementalRelations = await loadPlanRelations();
    expect(incrementalRelations).toHaveLength(2);
    expect(incrementalRelations).toContainEqual(
      beforeRelations.find(relation => relation.id.startsWith('plan:atlas://plans/117-secondary->')),
    );
    expect(incrementalRelations.map(relation => relation.id)).toEqual([
      'plan:atlas://plans/116-persistence->plan:atlas://plans/117-secondary:related',
      'plan:atlas://plans/117-secondary->plan:atlas://plans/116-persistence:related',
    ]);
    for (const record of incrementalRecords) {
      const previous = before.find(candidate => candidate.id === record.id);
      if (record.id.includes('116-persistence.md')) {
        expect(record.content).toContain('Selective publication fixture.');
        expect(record.row_version).not.toBe(previous?.row_version);
      } else {
        expect(record).toEqual(previous);
      }
    }
    expect(queryObservations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          query: expect.stringMatching(/^delete\.atlas_source_records\.[0-9a-f]{12}$/),
          trigger: 'manual',
        }),
      ]),
    );
    await expect(
      pool.query(
        'SELECT source_id, count(*)::int AS count FROM atlas_plans GROUP BY source_id ORDER BY source_id',
      ),
    ).resolves.toMatchObject({ rows: [{ source_id: 'atlas', count: 2 }] });
    await expect(
      pool.query(
        "SELECT count(*)::int AS count FROM atlas_source_records WHERE source_id = 'product'",
      ),
    ).resolves.toMatchObject({ rows: [{ count: 0 }] });

    const projectionContent = async () => (await pool.query(
      `SELECT snapshot_json::jsonb - 'generatedAt' AS snapshot
         FROM projection_revisions ORDER BY started_at DESC LIMIT 1`,
    )).rows[0];
    const incrementalSnapshot = await projectionContent();
    expect(incrementalSnapshot?.snapshot).toBeDefined();
    const contentRows = (rows: Awaited<ReturnType<typeof loadSourceRecords>>) =>
      rows.map(({ row_version: _version, ...record }) => record);
    await inventoryAtlas.reconcile({ trigger: 'rebuild' });
    expect(contentRows(await loadSourceRecords())).toEqual(contentRows(incrementalRecords));
    expect(await projectionContent()).toEqual(incrementalSnapshot);
    const relationRows = (rows: Awaited<ReturnType<typeof loadPlanRelations>>) =>
      rows.map(({ row_version: _version, ...relation }) => relation);
    const rebuiltRelations = await loadPlanRelations();
    expect(relationRows(rebuiltRelations)).toEqual(relationRows(incrementalRelations));

    sourceVersion += 1;
    await inventoryAtlas.reconcile({ trigger: 'manual' });
    const newProvenance = await loadSourceRecords();
    const updatedRelations = await loadPlanRelations();
    expect(updatedRelations.map(relation => relation.id)).toEqual(
      rebuiltRelations.map(relation => relation.id),
    );
    expect(updatedRelations.map(relation => relation.source_revision_id)).toEqual([
      'atlas:markdown:inventory-6',
      'atlas:markdown:inventory-6',
    ]);
    await inventoryAtlas.reconcile({ trigger: 'rebuild' });
    expect(relationRows(await loadPlanRelations())).toEqual(relationRows(updatedRelations));
    expect(newProvenance.map(record => record.content)).toEqual(
      incrementalRecords.map(record => record.content),
    );
    expect(newProvenance.every(record => record.source_revision_id === 'atlas:markdown:inventory-6'))
      .toBe(true);
  }, postgresTestTimeout);

  it('reuses the full snapshot while unchanged and invalidates it after reconciliation', async () => {
    let revision = 10;
    const queryObservations: AtlasPostgresQueryObservation[] = [];
    const cachingAtlas = createAtlasPostgresApplication({
      pool,
      observePostgresQueries: true,
      onPostgresQuery: observation => queryObservations.push(observation),
      loadProjection: async () => {
        const observedAt = `2026-09-02T${revision}:00:00.000Z`;
        const projection = {
          evidenceFailures: [],
          evidenceSourceIds: ['atlas'],
          observedAt,
          observedPullRequests: [observedPullRequest],
          records,
          sourceRevisions: [
            {
              ...sourceRevisions[0]!,
              id: `atlas:markdown:cache-${revision}`,
              revision: `cache-${revision}`,
              observedAt,
            },
          ],
        };
        revision += 1;
        return projection;
      },
    });

    await cachingAtlas.reconcile({ trigger: 'manual' });
    queryObservations.length = 0;
    await cachingAtlas.getProjectionSnapshot();
    const projectionReadsAfterCacheMiss = queryObservations.filter(
      observation =>
        observation.statement === 'select' &&
        observation.table === 'projection_revisions' &&
        observation.operation === null,
    ).length;
    await cachingAtlas.getProjectionSnapshot();
    const projectionReadsAfterCacheHit = queryObservations.filter(
      observation =>
        observation.statement === 'select' &&
        observation.table === 'projection_revisions' &&
        observation.operation === null,
    ).length;

    expect(projectionReadsAfterCacheMiss).toBe(2);
    expect(projectionReadsAfterCacheHit).toBe(3);

    await cachingAtlas.reconcile({ trigger: 'manual' });
    await cachingAtlas.getProjectionSnapshot();
    const projectionReadsAfterReconciliation = queryObservations.filter(
      observation =>
        observation.statement === 'select' &&
        observation.table === 'projection_revisions' &&
        observation.operation === null,
    ).length;

    expect(projectionReadsAfterReconciliation).toBe(5);
  }, postgresTestTimeout);

  it('persists one idempotent Source ChangeSet application for an incremental webhook', async () => {
    const baselineRevisionResult = await pool.query<{
      revision: string;
      revision_kind: 'git' | 'content-sha256';
    }>(`
      SELECT revision.revision, revision.revision_kind
      FROM atlas_source_records AS record
      JOIN atlas_source_revisions AS revision ON revision.id = record.source_revision_id
      WHERE record.source_id = 'atlas'
      LIMIT 1
    `);
    const baselineRevision = baselineRevisionResult.rows[0]!;
    const baselineRecords = await atlas.getSourceRecords();
    const targetRecords = baselineRecords.map(record =>
      record.sourcePath === 'plans/current/116-persistence.md'
        ? { ...record, content: `${record.content}\nIncremental ChangeSet.` }
        : record,
    );
    const targetRevisionKey = `changeset-${randomUUID()}`;
    const observedAt = '2026-12-01T00:00:00.000Z';
    const deliveryId = `changeset-delivery-${randomUUID()}`;
    const source = atlasSourceRef('atlas');
    const sourceChangeSet = deriveAtlasSourceChangeSet({
      baseRecords: baselineRecords,
      baseRevision: {
        revisionKey: baselineRevision.revision,
        revisionScheme: baselineRevision.revision_kind,
        source,
      },
      observedAt,
      providerDeliveryId: deliveryId,
      targetRecords,
      targetRevision: { revisionKey: targetRevisionKey, revisionScheme: 'git', source },
    });
    let loads = 0;
    const parseRecordArtifact = vi.fn(parseAtlasSourceRecordArtifact);
    const changeSetAtlas = createAtlasPostgresApplication({
      pool,
      parseRecordArtifact,
      loadProjection: async () => {
        loads += 1;
        return {
          evidenceFailures: [],
          evidenceSourceIds: ['atlas'],
          observedAt,
          observedPullRequests: [observedPullRequest],
          records: targetRecords,
          sourceChangeSet,
          sourceRevisions: [
            {
              ...sourceRevisions[0]!,
              id: `atlas:markdown:${targetRevisionKey}`,
              revision: targetRevisionKey,
              observedAt,
            },
          ],
        };
      },
    });
    const webhook: AtlasRepositoryPushInput = {
      after: targetRevisionKey,
      before: baselineRevision.revision,
      deliveryId,
      installationId: '1234',
      ref: 'refs/heads/main',
      repositoryFullName: 'javifernandes/atlas',
    };
    const invoke = () =>
      changeSetAtlas.application.invokeOperation(
        changeSetAtlas.application.graph.entities.ProjectionRevision.domain.refreshAfterPush,
        webhook,
      );

    await expect(invoke()).resolves.toMatchObject({ ok: true, value: { duplicate: false } });
    await expect(invoke()).resolves.toMatchObject({ ok: true, value: { duplicate: true } });
    expect(loads).toBe(1);
    expect(parseRecordArtifact).toHaveBeenCalledOnce();
    expect(parseRecordArtifact).toHaveBeenCalledWith(
      expect.objectContaining({ sourcePath: 'plans/current/116-persistence.md' }),
    );
    await expect(
      pool.query(
        `SELECT source_id, operation_count, provider_delivery_id
         FROM atlas_source_change_sets
         WHERE id = $1`,
        [sourceChangeSet.id],
      ),
    ).resolves.toMatchObject({
      rows: [
        {
          source_id: 'atlas',
          operation_count: 1,
          provider_delivery_id: deliveryId,
        },
      ],
    });
    await expect(
      pool.query(
        `SELECT application.status
         FROM atlas_source_change_set_applications AS application
         WHERE application.change_set_id = $1`,
        [sourceChangeSet.id],
      ),
    ).resolves.toMatchObject({ rows: [{ status: 'applied' }] });
    await expect(
      pool.query(
        `SELECT source_frontier
         FROM atlas_materialization_checkpoints
         WHERE scope_id = 'atlas:canonical-projection'
           AND derivation_id = $1`,
        [ATLAS_PARSED_RECORD_MATERIALIZER_ID],
      ),
    ).resolves.toMatchObject({ rows: [{ source_frontier: expect.stringContaining('sha256:') }] });
  }, postgresTestTimeout);
});
