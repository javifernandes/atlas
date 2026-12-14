import { describe, expect, it, vi } from 'vitest';
import { Effect } from 'effect';
import { createInMemoryDataGraphStorage, toGraphReadRequest } from '@ontahi/core';
import {
  createRuntimeProtocolDispatcher,
  createRuntimeProtocolRequest,
  toOperationProtocolRequest,
} from '@ontahi/core/runtime/protocol';
import {
  createOperationInvocationDispatcher,
  withInvocationContext,
} from '@ontahi/core/runtime/server';
import {
  createGraphHttpIngressOperationDispatcher,
  createGraphHttpIngressRouter,
} from '@ontahi/core/runtime/server/ingress';

import { createAtlasGitHubWebhookIngressProvider } from '../github/webhook-ingress-provider';
import { createAtlasGitHubWebhookSignature } from '../github/webhook-signature';
import type { AtlasObservedPullRequest } from '../github/pull-request-evidence';
import { parseAtlasSourceRecords } from '../markdown/build-snapshot';
import type { AtlasMarkdownFile } from '../sources/markdown-source';
import { normalizeAtlasSourceRecord } from '../sources/normalized-source';
import {
  workspaceMembersQuery,
  workspaceSettingsQuery,
  workspaceSourcesQuery,
  workspaceContributorsQuery,
  workspaceInvitationsQuery,
} from '../workspace/workspace-client-query';
import {
  buildAtlasOntahiDataset,
  createAtlasOntahiApplication,
  createAtlasOntahiApplicationWithStorage,
  createAtlasPullRequestEvidenceMaterializer,
} from './atlas-application';

describe('Atlas Ontahi fit pilot', () => {
  it('keeps declared Goal links in the snapshot served to the Explorer', () => {
    const files: AtlasMarkdownFile[] = [
      {
        path: 'atlas/items/portable.md',
        content: '---\nid: portable\nkind: goal\ntitle: Portable execution\n---\n',
      },
      {
        path: 'plans/current/01-portable.md',
        content: '# 01. Portable runner\n\nStatus: current\nAdvances: portable\n',
      },
    ];
    const dataset = buildAtlasOntahiDataset(files.map(normalizeAtlasSourceRecord));
    const snapshot = JSON.parse(dataset.ProjectionRevision[0]!.snapshotJson);

    expect(snapshot.edges).toContainEqual({
      id: 'plan:plans/current/01-portable.md->atlas:portable:advances',
      from: 'plan:plans/current/01-portable.md',
      to: 'atlas:portable',
      kind: 'advances',
    });
  });

  it('hydrates package manifests and package-local items into the persisted domain dataset', async () => {
    const files: AtlasMarkdownFile[] = [
      {
        path: 'atlas/items/product.md',
        source: 'product',
        content: `---
id: product
kind: project
title: Product
status: active
---
`,
      },
      {
        path: 'packages/classroom/atlas.package.md',
        source: 'product',
        content: `---
id: product.classroom
kind: package
title: Classroom
parent: product
status: active
---
`,
      },
      {
        path: 'packages/classroom/atlas/items/invitation.md',
        source: 'product',
        content: `---
id: product.classroom.invitation
kind: entity
title: Enrollment Invitation
parent: product.classroom
status: shaping
---
`,
      },
    ];
    const atlas = createAtlasOntahiApplication(files.map(normalizeAtlasSourceRecord));

    await expect(atlas.getItemContext('product.classroom')).resolves.toMatchObject({
      kind: 'package',
      semanticId: 'product.classroom',
      status: 'active',
      children: [{ semanticId: 'product.classroom.invitation', title: 'Enrollment Invitation' }],
    });
  });

  it('hydrates normalized records and preserves declared relations before viewer derivation', async () => {
    const files: AtlasMarkdownFile[] = [
      {
        path: 'plans/next/10-reader-evolution.md',
        source: 'product',
        content: `# Reader Evolution
Status: next

## Related

[Runtime Foundation](platform://plans/20-runtime-foundation)
`,
      },
      {
        path: 'plans/next/11-reader-playback.md',
        source: 'product',
        content: `# Reader Playback
Status: next
Parent plan: [Reader Evolution](product://plans/10-reader-evolution)
`,
      },
      {
        path: 'plans/done/20-runtime-foundation.md',
        source: 'platform',
        content: `# Runtime Foundation
Status: done
`,
      },
      {
        path: 'atlas/items/product.md',
        source: 'product',
        content: `---
id: product
kind: project
title: Product
status: in-progress
relatedPlans:
  - plans/next/10-reader-evolution.md
---
`,
      },
      {
        path: 'atlas/items/product/reader.md',
        source: 'product',
        content: `---
id: product.reader
kind: experience
title: Reader Experience
parent: product
status: shaping
typeOf:
  - product.experience
supports:
  - platform
relatedPlans:
  - plans/next/10-reader-evolution.md
  - plans/next/11-reader-playback.md
---
`,
      },
      {
        path: 'atlas/items/product/experience.md',
        source: 'product',
        content: `---
id: product.experience
kind: concept
title: Experience
parent: product
status: active
---
`,
      },
      {
        path: 'atlas/items/product/reader/audio.md',
        source: 'product',
        content: `---
id: product.reader.audio
kind: capability
title: Reader Audio
parent: product.reader
status: idea
relatedPlans: []
---
`,
      },
      {
        path: 'atlas/items/platform.md',
        source: 'platform',
        content: `---
id: platform
kind: project
title: Platform
status: in-progress
relatedPlans:
  - plans/done/20-runtime-foundation.md
---
`,
      },
    ];
    const atlas = createAtlasOntahiApplication(files.map(normalizeAtlasSourceRecord));

    await expect(atlas.getItemContext('product.reader')).resolves.toEqual({
      id: 'atlas:product.reader',
      semanticId: 'product.reader',
      title: 'Reader Experience',
      kind: 'item',
      status: 'shaping',
      parent: {
        id: 'atlas:product',
        semanticId: 'product',
        title: 'Product',
      },
      children: [
        {
          id: 'atlas:product.reader.audio',
          semanticId: 'product.reader.audio',
          title: 'Reader Audio',
        },
      ],
      shapingBindings: [
        {
          plan: {
            id: 'plan:product://plans/10-reader-evolution',
            path: 'product://plans/10-reader-evolution',
            title: 'Reader Evolution',
            status: 'next',
          },
        },
        {
          plan: {
            id: 'plan:product://plans/11-reader-playback',
            path: 'product://plans/11-reader-playback',
            title: 'Reader Playback',
            status: 'next',
          },
        },
      ],
    });
    await expect(atlas.getItemContext('product')).resolves.toMatchObject({
      shapingBindings: [
        {
          plan: {
            path: 'product://plans/10-reader-evolution',
          },
        },
      ],
    });
    await expect(atlas.getItemContexts()).resolves.toMatchObject({
      product: { semanticId: 'product' },
      'product.reader': { semanticId: 'product.reader' },
      'product.reader.audio': { semanticId: 'product.reader.audio' },
      platform: { semanticId: 'platform' },
    });
    await expect(atlas.getTopologyEdges()).resolves.toEqual(
      expect.arrayContaining([
        {
          id: 'root:planning->atlas:product:contains',
          from: 'root:planning',
          to: 'atlas:product',
          kind: 'contains',
        },
        {
          id: 'atlas:product->atlas:product.reader:contains',
          from: 'atlas:product',
          to: 'atlas:product.reader',
          kind: 'contains',
        },
        {
          id: 'atlas:product.reader->atlas:platform:supports',
          from: 'atlas:product.reader',
          to: 'atlas:platform',
          kind: 'supports',
        },
        {
          id: 'atlas:product.reader->atlas:product.experience:type-of',
          from: 'atlas:product.reader',
          to: 'atlas:product.experience',
          kind: 'type-of',
        },
        {
          id: 'atlas:product.reader->plan:product://plans/10-reader-evolution:shaped-by',
          from: 'atlas:product.reader',
          to: 'plan:product://plans/10-reader-evolution',
          kind: 'shaped-by',
        },
        {
          id: 'plan:product://plans/10-reader-evolution->plan:product://plans/11-reader-playback:contains',
          from: 'plan:product://plans/10-reader-evolution',
          to: 'plan:product://plans/11-reader-playback',
          kind: 'contains',
        },
        {
          id: 'plan:product://plans/10-reader-evolution->plan:platform://plans/20-runtime-foundation:related',
          from: 'plan:product://plans/10-reader-evolution',
          to: 'plan:platform://plans/20-runtime-foundation',
          kind: 'related',
        },
      ]),
    );
    expect(await atlas.getTopologyEdges()).not.toContainEqual(
      expect.objectContaining({
        from: 'atlas:product',
        to: 'plan:product://plans/10-reader-evolution',
        kind: 'shaped-by',
      }),
    );
    expect(atlas.application.graph.entities).toMatchObject({
      AtlasItem: expect.objectContaining({ name: 'AtlasItem' }),
      AtlasPlan: expect.objectContaining({ name: 'AtlasPlan' }),
      AtlasExecutionStream: expect.objectContaining({ name: 'AtlasExecutionStream' }),
      AtlasExecutionStreamActivity: expect.objectContaining({
        name: 'AtlasExecutionStreamActivity',
      }),
      AtlasExecutionStreamRoot: expect.objectContaining({ name: 'AtlasExecutionStreamRoot' }),
      EvidenceBinding: expect.objectContaining({ name: 'EvidenceBinding' }),
      AtlasPlanRelationBinding: expect.objectContaining({ name: 'AtlasPlanRelationBinding' }),
      AtlasShapingBinding: expect.objectContaining({ name: 'AtlasShapingBinding' }),
      AtlasSupportBinding: expect.objectContaining({ name: 'AtlasSupportBinding' }),
      AtlasTypeBinding: expect.objectContaining({ name: 'AtlasTypeBinding' }),
      PullRequest: expect.objectContaining({ name: 'PullRequest' }),
    });
    const closeStream = atlas.application.graph.entities.AtlasExecutionStream.domain.close;
    const forkStream = atlas.application.graph.entities.AtlasExecutionStream.domain.fork;
    const setArchivedStream =
      atlas.application.graph.entities.AtlasExecutionStream.domain.setArchived;
    expect(closeStream.id).toBe('AtlasExecutionStream.close');
    expect(closeStream.authority).toBe('server');
    expect(closeStream.exposure).toBe('bridge');
    expect(forkStream.id).toBe('AtlasExecutionStream.fork');
    expect(forkStream.authority).toBe('server');
    expect(forkStream.exposure).toBe('bridge');
    expect(setArchivedStream.id).toBe('AtlasExecutionStream.setArchived');
    expect(setArchivedStream.authority).toBe('server');
    expect(setArchivedStream.exposure).toBe('bridge');
    await expect(
      withInvocationContext({ principal: null }, () =>
        atlas.application.checkPermission(closeStream, { id: 'stream-1' }),
      ),
    ).resolves.toMatchObject({ allowed: false, reason: 'not_authenticated' });
    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'service', subject: 'worker-1' } },
        () => atlas.application.checkPermission(closeStream, { id: 'stream-1' }),
      ),
    ).resolves.toMatchObject({ allowed: false, reason: 'not_authorized' });
    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' } },
        () => atlas.application.checkPermission(closeStream, { id: 'stream-1' }),
      ),
    ).resolves.toEqual({ allowed: true });
    await expect(
      atlas.runtimeProtocol.dispatcher(
        createRuntimeProtocolRequest({
          id: 'close-permission',
          family: 'operation',
          body: toOperationProtocolRequest({
            kind: 'check-permission',
            operationId: closeStream.id,
            input: { id: 'stream-1' },
          }),
        }),
        {
          principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
          workspace: null,
        },
      ),
    ).resolves.toMatchObject({
      body: { kind: 'permission-result', result: { allowed: true } },
    });
    await expect(
      atlas.runtimeProtocol.dispatcher(
        createRuntimeProtocolRequest({
          id: 'server-only-reconcile',
          family: 'operation',
          body: toOperationProtocolRequest({
            kind: 'invoke',
            operationId: 'ProjectionRevision.reconcile',
            input: { trigger: 'manual' },
          }),
        }),
        {
          principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
          workspace: null,
        },
      ),
    ).resolves.toMatchObject({
      body: {
        kind: 'invocation-result',
        result: { ok: false, kind: 'rejected', reason: 'unknown_operation' },
      },
    });
  });

  it('scopes Workspace settings reads to the trusted active Workspace authority', async () => {
    const dataset = {
      AtlasWorkspace: [
        { id: 'workspace-1', slug: 'atlas', name: 'Atlas', visibility: 'private' },
        { id: 'workspace-2', slug: 'other', name: 'Other', visibility: 'private' },
      ],
      AtlasWorkspaceMembership: [
        {
          id: 'membership-1',
          workspaceId: 'workspace-1',
          userId: 'user-1',
          role: 'owner',
          status: 'active',
        },
        {
          id: 'membership-2',
          workspaceId: 'workspace-2',
          userId: 'user-2',
          role: 'owner',
          status: 'active',
        },
        {
          id: 'membership-3',
          workspaceId: 'workspace-1',
          userId: 'user-3',
          role: 'viewer',
          status: 'suspended',
        },
      ],
      AtlasUser: [
        { id: 'user-1', name: 'Owner', email: 'owner@example.com', image: null },
        { id: 'user-2', name: 'Other Owner', email: 'other@example.com', image: null },
        { id: 'user-3', name: 'Suspended', email: 'suspended@example.com', image: null },
      ],
      AtlasWorkspaceSource: [
        {
          id: 'source-1',
          workspaceId: 'workspace-1',
          sourceId: 'atlas',
          provider: 'github',
          repository: 'javifernandes/atlas',
          ref: 'main',
          status: 'active',
          contributorAccess: 'approval-required',
        },
        {
          id: 'source-2',
          workspaceId: 'workspace-2',
          sourceId: 'other',
          provider: 'github',
          repository: 'example/other',
          ref: 'main',
          status: 'active',
          contributorAccess: 'off',
        },
      ],
      AtlasWorkspaceContributor: [
        {
          id: 'contributor-1',
          workspaceId: 'workspace-1',
          workspaceSourceId: 'source-1',
          sourceId: 'atlas',
          provider: 'github',
          providerAccountId: '42',
          login: 'owner',
          avatarUrl: null,
          kind: 'person',
          contributionCount: 2,
          lastContributedAt: '2026-11-01T00:00:00.000Z',
          linkedUserId: 'user-1',
        },
        {
          id: 'contributor-2',
          workspaceId: 'workspace-2',
          workspaceSourceId: 'source-2',
          sourceId: 'other',
          provider: 'github',
          providerAccountId: '84',
          login: 'other-owner',
          avatarUrl: null,
          kind: 'person',
          contributionCount: 1,
          lastContributedAt: '2026-11-01T00:00:00.000Z',
          linkedUserId: 'user-2',
        },
      ],
      AtlasWorkspaceInvitation: [
        {
          id: 'invitation-1',
          workspaceId: 'workspace-1',
          invitedByUserId: 'user-1',
          recipientKind: 'github',
          recipientUserId: null,
          recipientProvider: 'github',
          recipientProviderAccountId: '99',
          claimPolicy: 'provider-identity',
          proposedRole: 'collaborator',
          status: 'pending',
          claimedByUserId: null,
          membershipId: null,
          expiresAt: '2026-11-20T00:00:00.000Z',
          createdAt: '2026-11-01T00:00:00.000Z',
          updatedAt: '2026-11-01T00:00:00.000Z',
        },
        {
          id: 'invitation-2',
          workspaceId: 'workspace-2',
          invitedByUserId: 'user-2',
          recipientKind: 'github',
          recipientUserId: null,
          recipientProvider: 'github',
          recipientProviderAccountId: '100',
          claimPolicy: 'provider-identity',
          proposedRole: 'viewer',
          status: 'pending',
          claimedByUserId: null,
          membershipId: null,
          expiresAt: '2026-11-20T00:00:00.000Z',
          createdAt: '2026-11-01T00:00:00.000Z',
          updatedAt: '2026-11-01T00:00:00.000Z',
        },
      ],
    };
    const atlas = createAtlasOntahiApplicationWithStorage({
      storage: createInMemoryDataGraphStorage({ dataset }),
      capabilities: {
        runtime: {
          projection: { reconcile: () => Effect.die('unused') },
          proposals: { linkPlanToItem: () => Effect.die('unused') },
          workspaceAuthorization: { roleFor: () => Effect.succeed(null) },
        },
      },
    });
    const request = createRuntimeProtocolRequest({
      id: 'workspace-settings',
      family: 'graph.read',
      body: toGraphReadRequest(workspaceSettingsQuery, 'run'),
    });

    await expect(
      atlas.runtimeProtocol.dispatcher(request, {
        principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
        workspace: { id: 'workspace-1', role: 'owner' },
      }),
    ).resolves.toMatchObject({
      family: 'graph.read',
      body: {
        kind: 'graph-read-result',
        value: [
          {
            id: 'workspace-1',
          },
        ],
      },
    });
    const membersRequest = createRuntimeProtocolRequest({
      id: 'workspace-members',
      family: 'graph.read',
      body: toGraphReadRequest(workspaceMembersQuery, 'run'),
    });
    const response = await atlas.runtimeProtocol.dispatcher(membersRequest, {
      principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
      workspace: { id: 'workspace-1', role: 'owner' },
    });
    expect(response).toMatchObject({
      body: {
        kind: 'graph-read-result',
        value: [
          expect.objectContaining({
            id: 'membership-1',
            user: expect.objectContaining({ email: 'owner@example.com' }),
          }),
        ],
      },
    });
    expect(JSON.stringify(response)).not.toContain('other@example.com');
    expect(JSON.stringify(response)).not.toContain('suspended@example.com');

    const sourcesResponse = await atlas.runtimeProtocol.dispatcher(
      createRuntimeProtocolRequest({
        id: 'workspace-sources',
        family: 'graph.read',
        body: toGraphReadRequest(workspaceSourcesQuery, 'run'),
      }),
      {
        principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
        workspace: { id: 'workspace-1', role: 'owner' },
      },
    );
    expect(sourcesResponse).toMatchObject({
      body: {
        kind: 'graph-read-result',
        value: [expect.objectContaining({ repository: 'javifernandes/atlas' })],
      },
    });
    expect(JSON.stringify(sourcesResponse)).not.toContain('example/other');

    const contributorsResponse = await atlas.runtimeProtocol.dispatcher(
      createRuntimeProtocolRequest({
        id: 'workspace-contributors',
        family: 'graph.read',
        body: toGraphReadRequest(workspaceContributorsQuery, 'run'),
      }),
      {
        principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
        workspace: { id: 'workspace-1', role: 'owner' },
      },
    );
    expect(contributorsResponse).toMatchObject({
      body: {
        kind: 'graph-read-result',
        value: [expect.objectContaining({ login: 'owner', contributionCount: 2 })],
      },
    });
    expect(JSON.stringify(contributorsResponse)).not.toContain('other-owner');

    const invitationsRequest = createRuntimeProtocolRequest({
      id: 'workspace-invitations',
      family: 'graph.read',
      body: toGraphReadRequest(workspaceInvitationsQuery, 'run'),
    });
    const invitationsResponse = await atlas.runtimeProtocol.dispatcher(invitationsRequest, {
      principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
      workspace: { id: 'workspace-1', role: 'owner' },
    });
    expect(invitationsResponse).toMatchObject({
      body: {
        kind: 'graph-read-result',
        value: [expect.objectContaining({ id: 'invitation-1' })],
      },
    });
    expect(JSON.stringify(invitationsResponse)).not.toContain('invitation-2');

    await expect(
      atlas.runtimeProtocol.dispatcher(invitationsRequest, {
        principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' },
        workspace: { id: 'workspace-1', role: 'viewer' },
      }),
    ).resolves.toMatchObject({ body: { kind: 'graph-read-result', value: [] } });

    await expect(
      atlas.runtimeProtocol.dispatcher(request, { principal: null, workspace: null }),
    ).resolves.toMatchObject({ body: { kind: 'graph-read-result', value: [] } });
  });

  it('forks selected source-tree Plans transactionally for the authenticated owner', async () => {
    const files: AtlasMarkdownFile[] = [
      {
        path: 'plans/current/124-streams.md',
        source: 'atlas',
        content: '# 124. Streams\n\nStatus: current\n',
      },
      {
        path: 'plans/current/125-routing.md',
        source: 'atlas',
        content: `# 125. Routing

Status: current

Parent plan: [Streams](124-streams.md)
`,
      },
      {
        path: 'plans/current/149-interaction-model-v0.md',
        source: 'atlas',
        content: '# 149. Interaction Model v0\n\nStatus: current\n',
      },
    ];
    const userId = '5c388354-c812-469e-b99d-a074ff108263';
    const sourceStreamId = '43bd10df-f2cf-4f05-8f1d-3666f5614771';
    const timestamp = '2026-09-03T00:00:00.000Z';
    const sourceDataset = buildAtlasOntahiDataset(
      files.map(normalizeAtlasSourceRecord),
    );
    const dataset = {
      ...sourceDataset,
      AtlasUser: [
        {
          id: userId,
          name: 'Session Owner',
          email: 'session-owner@example.com',
          emailVerified: true,
          image: null,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
      AtlasExecutionStream: [
        {
          id: sourceStreamId,
          userId,
          mode: 'implicit',
          status: 'open',
          title: 'Streams',
          currentFocusPlanId: 'plan:atlas://plans/149-interaction-model-v0',
          forkedFromStreamId: null,
          openedAt: timestamp,
          closedAt: null,
          archivedAt: null,
          lastActivityAt: null,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
      AtlasExecutionStreamRoot: [
        {
          id: `execution-stream-root:${sourceStreamId}:plan:atlas://plans/124-streams`,
          streamId: sourceStreamId,
          planId: 'plan:atlas://plans/124-streams',
          addedAt: timestamp,
        },
      ],
    };
    const atlas = createAtlasOntahiApplicationWithStorage({
      storage: createInMemoryDataGraphStorage({ dataset }),
      capabilities: {
        runtime: {
          projection: { reconcile: () => Effect.die('unused') },
          proposals: { linkPlanToItem: () => Effect.die('unused') },
          workspaceAuthorization: { roleFor: () => Effect.succeed(null) },
        },
      },
    });
    const entities = atlas.application.graph.entities;

    await expect(
      withInvocationContext(
        {
          principal: {
            issuer: 'atlas',
            kind: 'user',
            subject: '26a09541-2cc4-4f86-b02d-34b8e8e29a52',
          },
        },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.fork,
            {
              sourceStreamId,
              title: 'Not owned',
              planIds: ['plan:atlas://plans/125-routing'],
            },
          ),
      ),
    ).resolves.toMatchObject({
      ok: false,
      failure: { reason: 'not_found' },
    });
    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.setArchived,
            { id: sourceStreamId, archived: true },
          ),
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: { id: sourceStreamId, archived: true, archivedAt: expect.any(String) },
    });
    await expect(atlas.getExecutionStreams(userId)).resolves.toEqual([
      expect.objectContaining({
        id: sourceStreamId,
        status: 'open',
        archivedAt: expect.any(String),
      }),
    ]);
    await withInvocationContext(
      { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
      () =>
        atlas.application.invokeOperation(
          entities.AtlasExecutionStream.domain.setArchived,
          { id: sourceStreamId, archived: false },
        ),
    );
    await expect(
      withInvocationContext(
        {
          principal: {
            issuer: 'atlas',
            kind: 'user',
            subject: '26a09541-2cc4-4f86-b02d-34b8e8e29a52',
          },
        },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.setArchived,
            { id: sourceStreamId, archived: true },
          ),
      ),
    ).resolves.toMatchObject({
      ok: false,
      failure: { reason: 'not_found' },
    });

    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.fork,
            { sourceStreamId, title: 'Empty fork', planIds: [] },
          ),
      ),
    ).resolves.toMatchObject({
      ok: false,
      failure: { reason: 'invalid_input' },
    });

    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.fork,
            {
              sourceStreamId,
              title: 'Routing',
              planIds: ['plan:atlas://plans/125-routing'],
            },
          ),
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: {
        forkedFromStreamId: sourceStreamId,
        rootPlanIds: ['plan:atlas://plans/125-routing'],
        title: 'Routing',
      },
    });

    await expect(atlas.getExecutionStreams(userId)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          mode: 'explicit',
          title: 'Routing',
          forkedFromStream: { id: sourceStreamId, title: 'Streams' },
          roots: [expect.objectContaining({ id: 'plan:atlas://plans/125-routing' })],
          activities: [],
        }),
      ]),
    );

    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.fork,
            {
              sourceStreamId,
              title: 'Interaction Model',
              planIds: ['plan:atlas://plans/149-interaction-model-v0'],
            },
          ),
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: {
        forkedFromStreamId: sourceStreamId,
        rootPlanIds: ['plan:atlas://plans/149-interaction-model-v0'],
        title: 'Interaction Model',
      },
    });

    await withInvocationContext(
      { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
      () =>
        atlas.application.invokeOperation(
          entities.AtlasExecutionStream.domain.close,
          { id: sourceStreamId },
        ),
    );
    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.setArchived,
            { id: sourceStreamId, archived: true },
          ),
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: { id: sourceStreamId, archived: true, archivedAt: expect.any(String) },
    });
    await expect(atlas.getExecutionStreams(userId)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: sourceStreamId,
          status: 'closed',
          archivedAt: expect.any(String),
        }),
      ]),
    );
    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.setArchived,
            { id: sourceStreamId, archived: false },
          ),
      ),
    ).resolves.toMatchObject({
      ok: true,
      value: { id: sourceStreamId, archived: false, archivedAt: null },
    });
    await expect(
      withInvocationContext(
        { principal: { issuer: 'atlas', kind: 'user', subject: userId } },
        () =>
          atlas.application.invokeOperation(
            entities.AtlasExecutionStream.domain.fork,
            {
              sourceStreamId,
              title: 'Closed source',
              planIds: ['plan:atlas://plans/125-routing'],
            },
          ),
      ),
    ).resolves.toMatchObject({
      ok: false,
      failure: { reason: 'invalid_state' },
    });
  });

  it('hydrates explicit merged PR evidence for both plans and semantic items', async () => {
    const files: AtlasMarkdownFile[] = [
      {
        path: 'plans/current/102-evidence.md',
        source: 'atlas',
        content: '# Evidence\nStatus: current\n',
      },
      {
        path: 'atlas/items/evidence.md',
        source: 'atlas',
        content: `---
id: atlas.evidence
kind: evidence
title: Evidence
status: shaping
relatedPlans:
  - plans/current/102-evidence.md
---
`,
      },
    ];
    const pullRequest: AtlasObservedPullRequest = {
      id: 'github:javifernandes/atlas#8',
      sourceId: 'atlas',
      repositoryFullName: 'javifernandes/atlas',
      number: 8,
      title: 'Connect merged PR evidence',
      url: 'https://github.com/javifernandes/atlas/pull/8',
      authorAvatarUrl: 'https://avatars.example/javi',
      authorProviderAccountId: '101',
      authorLogin: 'javi',
      mergedByAvatarUrl: 'https://avatars.example/maintainer',
      mergedByLogin: 'maintainer',
      mergedAt: '2026-09-01T10:00:00Z',
      mergeCommitSha: 'abc123',
      directives: [
        { kind: 'implements', target: 'plans/current/102-evidence.md' },
        { kind: 'implements', target: '102' },
        { kind: 'shapes', target: 'atlas.evidence' },
        { kind: 'shapes', target: 'missing.item' },
      ],
    };
    const records = files.map(normalizeAtlasSourceRecord);
    const atlas = createAtlasOntahiApplication(records, { observedPullRequests: [pullRequest] });
    const source = parseAtlasSourceRecords(records);
    const materialize = createAtlasPullRequestEvidenceMaterializer();
    const accepted = [{
      sourceId: 'atlas',
      snapshot: { frontier: 'f1', records: [{ id: pullRequest.id, record: pullRequest }] },
    }];
    const initial = await materialize(source, [pullRequest], accepted);
    expect(initial.mode).toBe('rebuilt');
    expect(initial.evidence.bindings).toHaveLength(2);
    const restored = createAtlasPullRequestEvidenceMaterializer(
      JSON.parse(JSON.stringify(initial.checkpoint)),
    );
    await expect(restored(source, [pullRequest], accepted)).resolves.toEqual({
      ...initial,
      mode: 'reused',
      derivedPullRequestCount: 0,
    });
    const added = { ...pullRequest, id: 'github:javifernandes/atlas#9', number: 9 };
    const acceptedBoth = [{
      sourceId: 'atlas',
      snapshot: {
        frontier: 'f2',
        records: [pullRequest, added].map(record => ({ id: record.id, record })),
      },
    }];
    const both = await restored(source, [pullRequest, added], acceptedBoth);
    const rebuilt = await createAtlasPullRequestEvidenceMaterializer()(
      source,
      [pullRequest, added],
      acceptedBoth,
    );
    expect(both).toEqual({
      evidence: rebuilt.evidence,
      checkpoint: rebuilt.checkpoint,
      mode: 'incremental',
      derivedPullRequestCount: 1,
    });

    const overlay = { ...pullRequest, directives: [] };
    await expect(restored(source, [overlay, added], acceptedBoth)).resolves.toMatchObject({
      mode: 'incremental',
      derivedPullRequestCount: 1,
      evidence: { bindings: both.evidence.bindings.filter(binding => binding.pullRequestId === added.id) },
    });
    const removed = [{
      sourceId: 'atlas',
      snapshot: { frontier: 'f3', records: [{ id: added.id, record: added }] },
    }];
    await expect(restored(source, [added], removed)).resolves.toMatchObject({
      mode: 'incremental',
      derivedPullRequestCount: 0,
      evidence: { pullRequests: [added] },
    });
    await expect(restored(source, [added], removed)).resolves.toMatchObject({ mode: 'reused' });

    await expect(restored({ ...source, items: [] }, [added], removed)).resolves.toMatchObject({
      mode: 'rebuilt',
      derivedPullRequestCount: 1,
      evidence: { bindings: [{ targetKind: 'plan' }] },
    });

    await expect(atlas.getEvidence()).resolves.toEqual([
      expect.objectContaining({
        kind: 'shapes',
        provenance: 'explicit',
        targetNodeId: 'atlas:atlas.evidence',
        pullRequest: expect.objectContaining({
          authorAvatarUrl: 'https://avatars.example/javi',
          mergedByLogin: 'maintainer',
          repositoryFullName: 'javifernandes/atlas',
          number: 8,
        }),
      }),
      expect.objectContaining({
        kind: 'implements',
        provenance: 'explicit',
        targetNodeId: 'plan:atlas://plans/102-evidence',
        pullRequest: expect.objectContaining({
          repositoryFullName: 'javifernandes/atlas',
          number: 8,
        }),
      }),
    ]);
    expect(atlas.application.graph.listHttpIngress()).toEqual([
      expect.objectContaining({
        operationId: 'PullRequest.refreshAfterMerge',
        route: '/api/ingress/github/webhook',
        provider: 'github-webhook',
        channel: 'source-control.pull-request.merged',
      }),
      expect.objectContaining({
        operationId: 'ProjectionRevision.refreshAfterPush',
        route: '/api/ingress/github/webhook',
        provider: 'github-webhook',
        channel: 'source-control.repository.pushed',
      }),
    ]);
  });

  it('projects published Component Versions from explicit Release notes', async () => {
    const files: AtlasMarkdownFile[] = [
      {
        path: 'plans/current/160-release-story.md',
        source: 'atlas',
        content: '# Release Story\nStatus: current\n',
      },
      {
        path: 'atlas/items/release-story.md',
        source: 'atlas',
        content: `---
id: atlas.release-story
kind: capability
title: Release Story
status: shaping
relatedPlans:
  - plans/current/160-release-story.md
---
`,
      },
    ];
    const atlas = createAtlasOntahiApplication(files.map(normalizeAtlasSourceRecord), {
      observedPullRequests: [
        {
          id: 'github:javifernandes/atlas#20',
          sourceId: 'atlas',
          repositoryFullName: 'javifernandes/atlas',
          number: 20,
          title: 'Materialize release story',
          url: 'https://github.com/javifernandes/atlas/pull/20',
          authorAvatarUrl: null,
          authorProviderAccountId: null,
          authorLogin: 'javi',
          mergedByAvatarUrl: null,
          mergedByLogin: 'javi',
          mergedAt: '2026-11-20T20:00:00Z',
          mergeCommitSha: 'abc1234567890',
          directives: [{ kind: 'shapes', target: 'atlas.release-story' }],
        },
      ],
      observedReleases: [
        {
          id: 'github-release:javifernandes/atlas#21',
          sourceId: 'atlas',
          repositoryFullName: 'javifernandes/atlas',
          tagName: 'v1.0.0-alpha.21',
          name: 'Atlas 1.0.0-alpha.21',
          url: 'https://github.com/javifernandes/atlas/releases/tag/v1.0.0-alpha.21',
          publishedAt: '2026-11-21T01:34:37Z',
          prerelease: true,
          componentVersions: [
            {
              id: 'github-release:javifernandes/atlas#21:@atlas/core@1.0.0-alpha.21',
              commitShas: ['abc1234'],
              packageName: '@atlas/core',
              version: '1.0.0-alpha.21',
              notes: 'Implements the release story.',
              directives: [
                { kind: 'implements', target: 'plans/current/160-release-story.md' },
              ],
            },
          ],
        },
      ],
    });

    await expect(atlas.getProjectionSnapshot()).resolves.toMatchObject({
      releases: [
        {
          tagName: 'v1.0.0-alpha.21',
          publishedAt: '2026-11-21T01:34:37Z',
          componentVersions: [
            {
              packageName: '@atlas/core',
              version: '1.0.0-alpha.21',
              bindings: [
                {
                  kind: 'implements',
                  provenance: 'explicit-release-note',
                  targetNodeId: 'plan:atlas://plans/160-release-story',
                },
                {
                  kind: 'shapes',
                  provenance: 'included-pull-request',
                  pullRequest: {
                    number: 20,
                    url: 'https://github.com/javifernandes/atlas/pull/20',
                  },
                  targetNodeId: 'atlas:atlas.release-story',
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it('returns no context when the semantic item is missing', async () => {
    const atlas = createAtlasOntahiApplication([]);

    await expect(atlas.getItemContext('missing')).resolves.toBeNull();
  });

  it('dispatches a signed merged PR webhook through Ontahi ingress', async () => {
    const invalidateRepository = vi.fn();
    const atlas = createAtlasOntahiApplication([], { invalidateRepository });
    const secret = 'atlas-test-secret';
    const router = createGraphHttpIngressRouter({
      routes: atlas.application.graph.listHttpIngress(),
      providers: {
        'github-webhook': createAtlasGitHubWebhookIngressProvider({ getSecret: () => secret }),
      },
      dispatch: createGraphHttpIngressOperationDispatcher({
        dispatcher: createOperationInvocationDispatcher(atlas.application),
      }),
    });
    const payload = JSON.stringify({
      action: 'closed',
      installation: { id: 1234 },
      repository: { full_name: 'acme/product' },
      pull_request: {
        number: 42,
        title: 'Connect implementation evidence',
        body: 'Atlas-Shapes: product.reader',
        html_url: 'https://github.com/acme/product/pull/42',
        merged: true,
        merged_at: '2026-09-01T10:00:00Z',
        merge_commit_sha: 'abc123',
        user: { id: 101, login: 'javi' },
      },
    });
    const response = await router.handle(
      new Request('https://atlas.test/api/ingress/github/webhook', {
        method: 'POST',
        headers: {
          'x-github-delivery': 'delivery-1',
          'x-github-event': 'pull_request',
          'x-hub-signature-256': createAtlasGitHubWebhookSignature(payload, secret),
        },
        body: payload,
      }),
    );

    expect(response.status).toBe(202);
    expect(invalidateRepository).toHaveBeenCalledOnce();
    expect(invalidateRepository).toHaveBeenCalledWith('acme/product');
  });

  it('returns a reviewable Markdown proposal through the Runtime Protocol operation family', async () => {
    const files: AtlasMarkdownFile[] = [
      {
        path: 'plans/current/10-runtime.md',
        source: 'atlas',
        content: '# Runtime\nStatus: current\n',
      },
      {
        path: 'atlas/items/runtime.md',
        source: 'atlas',
        content: `---
id: runtime
kind: capability
title: Runtime
status: shaping
relatedPlans: []
---
`,
      },
    ];
    const atlas = createAtlasOntahiApplication(files.map(normalizeAtlasSourceRecord));
    const dispatch = createRuntimeProtocolDispatcher({
      handlers: {
        operation: createOperationInvocationDispatcher(atlas.application),
      },
    });
    const request = createRuntimeProtocolRequest({
      id: 'atlas-proposal-1',
      family: 'operation',
      body: {
        version: 1,
        kind: 'invoke',
        operationId: 'AtlasItem.proposePlanLink',
        input: {
          item: {
            kind: 'entity-ref',
            entityName: 'AtlasItem',
            locator: { id: 'atlas:runtime' },
          },
          plan: {
            kind: 'entity-ref',
            entityName: 'AtlasPlan',
            locator: { id: 'plan:atlas://plans/10-runtime' },
          },
        },
      },
    });

    const response = await dispatch(request, {});

    expect(response).toMatchObject({
      protocol: 'ontahi.runtime',
      version: 1,
      id: 'atlas-proposal-1',
      kind: 'response',
      family: 'operation',
      body: {
        kind: 'invocation-result',
        result: {
          ok: true,
          kind: 'success',
          value: {
            status: 'proposed',
            itemSemanticId: 'runtime',
            planPath: 'atlas://plans/10-runtime',
            planReference: 'plans/current/10-runtime.md',
            sourcePath: 'atlas/items/runtime.md',
          },
        },
      },
    });
    expect(response).not.toHaveProperty('body.result.value.before');
    expect(response).not.toHaveProperty('body.result.value.after');
    expect(files[1]?.content).toContain('relatedPlans: []');
  });
});
