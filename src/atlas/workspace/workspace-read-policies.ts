import { Selection, type GraphReadPolicy } from '@ontahi/core';
import type { Principal } from '@ontahi/core/runtime/server';

import type { AtlasWorkspaceAuthority } from './workspace-access';
import {
  AtlasUser,
  AtlasWorkspace,
  AtlasWorkspaceMembership,
  AtlasWorkspaceInvitation,
  AtlasWorkspaceSource,
  AtlasWorkspaceContributor,
  AtlasWorkspaceProjectionRevision,
  AtlasWorkspaceSourceImport,
  AtlasItemChangeProposal,
  AtlasOutboundChange,
  AtlasChangeDelivery,
  AtlasChangeDeliveryEvent,
} from './workspace-entities';

export type AtlasRuntimeAuthority = {
  principal: Principal | null;
  workspace: AtlasWorkspaceAuthority | null;
};

const noSelection = { kind: 'none' } as const;

const workspaceScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasWorkspace, workspace => workspace.id.eq(authority.workspace!.id))
    : noSelection;

const membershipScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasWorkspaceMembership, membership =>
        membership.workspaceId.eq(authority.workspace!.id),
      ).and(membership => membership.status.eq('active'))
    : noSelection;

const sourceScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasWorkspaceSource, source =>
        source.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const invitationScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace?.role === 'owner'
    ? Selection.where(AtlasWorkspaceInvitation, invitation =>
        invitation.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const contributorScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasWorkspaceContributor, contributor =>
        contributor.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const sourceImportScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasWorkspaceSourceImport, sourceImport =>
        sourceImport.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const projectionRevisionScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasWorkspaceProjectionRevision, revision =>
        revision.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const itemChangeProposalScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasItemChangeProposal, proposal =>
        proposal.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const outboundChangeScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasOutboundChange, change =>
        change.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const changeDeliveryScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasChangeDelivery, delivery =>
        delivery.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

const changeDeliveryEventScope = ({ authority }: { authority: AtlasRuntimeAuthority }) =>
  authority.workspace
    ? Selection.where(AtlasChangeDeliveryEvent, event =>
        event.workspaceId.eq(authority.workspace!.id),
      )
    : noSelection;

export const atlasWorkspaceMemberReadPolicy = {
  entity: AtlasUser,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 100,
  fields: {
    id: { select: true },
    name: { select: true },
    email: { select: true },
    image: { select: true },
  },
  scope: ({ authority }) =>
    authority.workspace
      ? Selection.where(AtlasWorkspaceMembership, membership =>
          membership.workspaceId.eq(authority.workspace!.id),
        )
          .and(membership => membership.status.eq('active'))
          .through('user')
      : noSelection,
} satisfies GraphReadPolicy<typeof AtlasUser, AtlasRuntimeAuthority>;

const atlasWorkspaceMembershipUserReadPolicy = {
  entity: AtlasUser,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 100,
  fields: atlasWorkspaceMemberReadPolicy.fields,
  // The parent Membership is already restricted to the active Workspace. Reapplying the
  // root User policy here would traverse Membership again while materializing this relation.
  scope: 'all',
} satisfies GraphReadPolicy<typeof AtlasUser, AtlasRuntimeAuthority>;

export const atlasWorkspaceMembershipReadPolicy = {
  entity: AtlasWorkspaceMembership,
  selectionRelations: ['user'],
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 100,
  fields: {
    id: { select: true },
    workspaceId: { select: true },
    userId: { select: true },
    role: { select: true },
    status: { select: true },
  },
  relations: {
    user: atlasWorkspaceMembershipUserReadPolicy,
  },
  scope: membershipScope,
} satisfies GraphReadPolicy<typeof AtlasWorkspaceMembership, AtlasRuntimeAuthority>;

export const atlasWorkspaceInvitationReadPolicy = {
  entity: AtlasWorkspaceInvitation,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 100,
  fields: {
    id: { select: true },
    workspaceId: { select: true },
    recipientKind: { select: true },
    recipientUserId: { select: true },
    recipientProvider: { select: true },
    recipientProviderAccountId: { select: true },
    proposedRole: { select: true },
    status: { select: true },
    expiresAt: { select: true },
    createdAt: { select: true },
  },
  scope: invitationScope,
} satisfies GraphReadPolicy<typeof AtlasWorkspaceInvitation, AtlasRuntimeAuthority>;

export const atlasWorkspaceReadPolicy = {
  entity: AtlasWorkspace,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 1,
  fields: {
    id: { select: true },
    slug: { select: true },
    name: { select: true },
    visibility: { select: true },
  },
  scope: workspaceScope,
} satisfies GraphReadPolicy<typeof AtlasWorkspace, AtlasRuntimeAuthority>;

export const atlasWorkspaceSourceReadPolicy = {
  entity: AtlasWorkspaceSource,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 100,
  fields: {
    id: { select: true },
    workspaceId: { select: true },
    sourceId: { select: true },
    provider: { select: true },
    repository: { select: true },
    ref: { select: true },
    status: { select: true },
    contributorAccess: { select: true },
  },
  scope: sourceScope,
} satisfies GraphReadPolicy<typeof AtlasWorkspaceSource, AtlasRuntimeAuthority>;

export const atlasWorkspaceContributorReadPolicy = {
  entity: AtlasWorkspaceContributor,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 200,
  fields: {
    id: { select: true },
    workspaceId: { select: true },
    workspaceSourceId: { select: true },
    sourceId: { select: true },
    provider: { select: true },
    providerAccountId: { select: true },
    login: { select: true },
    avatarUrl: { select: true },
    kind: { select: true },
    contributionCount: { select: true },
    lastContributedAt: { select: true },
    linkedUserId: { select: true },
  },
  scope: contributorScope,
} satisfies GraphReadPolicy<typeof AtlasWorkspaceContributor, AtlasRuntimeAuthority>;

export const atlasWorkspaceSourceImportReadPolicy = {
  entity: AtlasWorkspaceSourceImport,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 50,
  fields: {
    id: { select: true },
    workspaceId: { select: true },
    triggerSourceId: { select: true },
    trigger: { select: true },
    providerDeliveryId: { select: true },
    triggerRevision: { select: true },
    pullRequestNumber: { select: true },
    pullRequestTitle: { select: true },
    pullRequestAuthorAvatarUrl: { select: true },
    repository: { select: true },
    observedRevision: { select: true },
    status: { select: true },
    startedAt: { select: true, order: true },
    completedAt: { select: true },
    error: { select: true },
    diagnosticsJson: { select: true },
  },
  scope: sourceImportScope,
} satisfies GraphReadPolicy<typeof AtlasWorkspaceSourceImport, AtlasRuntimeAuthority>;

export const atlasWorkspaceProjectionRevisionReadPolicy = {
  entity: AtlasWorkspaceProjectionRevision,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 1,
  fields: {
    id: { select: true, order: true },
    workspaceId: { select: true },
    startedAt: { select: true, order: true },
  },
  scope: projectionRevisionScope,
} satisfies GraphReadPolicy<typeof AtlasWorkspaceProjectionRevision, AtlasRuntimeAuthority>;

export const atlasItemChangeProposalReadPolicy = {
  entity: AtlasItemChangeProposal,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 50,
  fields: {
    id: { select: true, order: true },
    workspaceId: { select: true },
    itemId: { select: true, filter: ['eq'] },
    baseRevision: { select: true },
    providerRunId: { select: true },
    currentRevisionId: { select: true },
    followupOfChangeId: { select: true },
    instruction: { select: true },
    selection: { select: true },
    anchorType: { select: true },
    anchorKey: { select: true },
    anchorMetadataJson: { select: true },
    summary: { select: true },
    baseContent: { select: true },
    proposedContent: { select: true },
    status: { select: true, filter: ['eq'] },
    createdAt: { select: true, order: true },
    resolvedAt: { select: true },
  },
  scope: itemChangeProposalScope,
} satisfies GraphReadPolicy<typeof AtlasItemChangeProposal, AtlasRuntimeAuthority>;

export const atlasOutboundChangeReadPolicy = {
  entity: AtlasOutboundChange,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 50,
  fields: {
    id: { select: true, order: true },
    workspaceId: { select: true },
    proposalId: { select: true },
    proposalRevisionId: { select: true },
    itemId: { select: true, filter: ['eq'] },
    sourceId: { select: true },
    sourcePath: { select: true },
    repository: { select: true },
    baseProviderRevision: { select: true },
    status: { select: true, filter: ['eq'] },
    createdAt: { select: true, order: true },
    updatedAt: { select: true, order: true },
    branchName: { select: true },
    commitSha: { select: true },
    pullRequestNumber: { select: true },
    pullRequestUrl: { select: true },
    publicationError: { select: true },
  },
  scope: outboundChangeScope,
} satisfies GraphReadPolicy<typeof AtlasOutboundChange, AtlasRuntimeAuthority>;

export const atlasChangeDeliveryReadPolicy = {
  entity: AtlasChangeDelivery,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 50,
  fields: {
    id: { select: true, order: true },
    workspaceId: { select: true },
    outboundChangeId: { select: true, filter: ['eq'] },
    itemId: { select: true, filter: ['eq'] },
    provider: { select: true, filter: ['eq'] },
    mode: { select: true, filter: ['eq'] },
    status: { select: true, filter: ['eq'] },
    externalKind: { select: true },
    externalId: { select: true },
    externalUrl: { select: true },
    providerRevision: { select: true },
    metadataJson: { select: true },
    error: { select: true },
    createdAt: { select: true, order: true },
    updatedAt: { select: true, order: true },
  },
  scope: changeDeliveryScope,
} satisfies GraphReadPolicy<typeof AtlasChangeDelivery, AtlasRuntimeAuthority>;

export const atlasChangeDeliveryEventReadPolicy = {
  entity: AtlasChangeDeliveryEvent,
  modes: ['run'],
  cardinalities: ['many'],
  maxLimit: 100,
  fields: {
    id: { select: true, order: true },
    workspaceId: { select: true },
    deliveryId: { select: true, filter: ['eq'] },
    type: { select: true, filter: ['eq'] },
    dataJson: { select: true },
    occurredAt: { select: true, order: true },
  },
  scope: changeDeliveryEventScope,
} satisfies GraphReadPolicy<typeof AtlasChangeDeliveryEvent, AtlasRuntimeAuthority>;

export const atlasWorkspaceReadPolicies = [
  atlasWorkspaceReadPolicy,
  atlasWorkspaceMembershipReadPolicy,
  atlasWorkspaceInvitationReadPolicy,
  atlasWorkspaceMemberReadPolicy,
  atlasWorkspaceSourceReadPolicy,
  atlasWorkspaceContributorReadPolicy,
  atlasWorkspaceSourceImportReadPolicy,
  atlasWorkspaceProjectionRevisionReadPolicy,
  atlasItemChangeProposalReadPolicy,
  atlasOutboundChangeReadPolicy,
  atlasChangeDeliveryReadPolicy,
  atlasChangeDeliveryEventReadPolicy,
] as const;
