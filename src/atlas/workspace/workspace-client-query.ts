'use client';

import {
  defineClientEntity,
  entity as defineEntitySchema,
  field,
} from '@ontahi/core';

const AtlasUserSchema = defineEntitySchema('AtlasUser', {
  id: field.id(),
  name: field.nonEmptyString({ trim: true }),
  email: field.nonEmptyString({ trim: true }),
  image: field.nullable(field.string()),
});

const AtlasWorkspaceMembershipSchema = defineEntitySchema('AtlasWorkspaceMembership', {
  id: field.id(),
  workspaceId: field.id(),
  userId: field.id(),
  role: field.enum(['owner', 'collaborator', 'viewer']),
  status: field.enum(['active', 'suspended']),
}).belongsTo('user', AtlasUserSchema, { via: 'userId' });

const AtlasWorkspaceSchema = defineEntitySchema('AtlasWorkspace', {
  id: field.id(),
  slug: field.nonEmptyString({ trim: true }),
  name: field.nonEmptyString({ trim: true }),
  visibility: field.enum(['private', 'public']),
}).hasMany('memberships', AtlasWorkspaceMembershipSchema, { via: 'workspaceId' });

const AtlasWorkspaceSourceSchema = defineEntitySchema('AtlasWorkspaceSource', {
  id: field.id(),
  workspaceId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  provider: field.enum(['github', 'local']),
  repository: field.nullable(field.string()),
  ref: field.nonEmptyString({ trim: true }),
  status: field.enum(['active', 'paused']),
  contributorAccess: field.enum(['off', 'approval-required', 'automatic-viewer']),
});

const AtlasWorkspaceInvitationSchema = defineEntitySchema('AtlasWorkspaceInvitation', {
  id: field.id(),
  workspaceId: field.id(),
  recipientKind: field.enum(['user', 'github']),
  recipientUserId: field.nullable(field.id()),
  recipientProvider: field.nullable(field.enum(['github'])),
  recipientProviderAccountId: field.nullable(field.string()),
  proposedRole: field.enum(['collaborator', 'viewer']),
  status: field.enum(['pending', 'claimed', 'accepted', 'declined', 'revoked', 'expired']),
  expiresAt: field.nonEmptyString({ trim: true }),
  createdAt: field.nonEmptyString({ trim: true }),
});

const AtlasWorkspaceContributorSchema = defineEntitySchema('AtlasWorkspaceContributor', {
  id: field.id(),
  workspaceId: field.id(),
  workspaceSourceId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  provider: field.enum(['github']),
  providerAccountId: field.nonEmptyString({ trim: true }),
  login: field.nonEmptyString({ trim: true }),
  avatarUrl: field.nullable(field.string()),
  kind: field.enum(['person', 'bot']),
  contributionCount: field.number(),
  lastContributedAt: field.nonEmptyString({ trim: true }),
  linkedUserId: field.nullable(field.id()),
});

const AtlasWorkspaceSourceImportSchema = defineEntitySchema('AtlasWorkspaceSourceImport', {
  id: field.id(),
  workspaceId: field.id(),
  triggerSourceId: field.nullable(field.id()),
  trigger: field.enum(['connection', 'manual', 'push', 'pull-request', 'source-removal']),
  providerDeliveryId: field.nullable(field.string()),
  triggerRevision: field.nullable(field.string()),
  pullRequestNumber: field.nullable(field.number()),
  pullRequestTitle: field.nullable(field.string()),
  pullRequestAuthorAvatarUrl: field.nullable(field.string()),
  repository: field.nullable(field.string()),
  observedRevision: field.nullable(field.string()),
  status: field.enum([
    'pending',
    'running',
    'completed',
    'failed',
    'cancel-requested',
    'compensating',
    'cancelled',
  ]),
  startedAt: field.nonEmptyString({ trim: true }),
  completedAt: field.nullable(field.string()),
  error: field.nullable(field.string()),
  diagnosticsJson: field.string(),
});

const AtlasWorkspaceProjectionRevisionSchema = defineEntitySchema(
  'AtlasWorkspaceProjectionRevision',
  {
    id: field.id(),
    workspaceId: field.id(),
    startedAt: field.nonEmptyString({ trim: true }),
  },
);

const AtlasItemChangeProposalSchema = defineEntitySchema('AtlasItemChangeProposal', {
  id: field.id(),
  workspaceId: field.id(),
  itemId: field.id(),
  baseRevision: field.nonEmptyString({ trim: true }),
  providerRunId: field.nonEmptyString({ trim: true }),
  instruction: field.nonEmptyString({ trim: true }),
  selection: field.nullable(field.string()),
  anchorType: field.enum(['item', 'block', 'text_range']),
  anchorKey: field.nullable(field.string()),
  anchorMetadataJson: field.string(),
  summary: field.nonEmptyString({ trim: true }),
  baseContent: field.string(),
  proposedContent: field.string(),
  status: field.enum(['ready', 'discarded', 'accepted', 'superseded']),
  createdAt: field.nonEmptyString({ trim: true }),
  resolvedAt: field.nullable(field.string()),
});

const AtlasOutboundChangeSchema = defineEntitySchema('AtlasOutboundChange', {
  id: field.id(),
  workspaceId: field.id(),
  proposalId: field.id(),
  itemId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  sourcePath: field.nonEmptyString({ trim: true }),
  repository: field.nonEmptyString({ trim: true }),
  baseProviderRevision: field.nonEmptyString({ trim: true }),
  status: field.enum(['pending-publication', 'publishing', 'published', 'failed', 'superseded']),
  createdAt: field.nonEmptyString({ trim: true }),
  updatedAt: field.nonEmptyString({ trim: true }),
  branchName: field.nullable(field.string()),
  commitSha: field.nullable(field.string()),
  pullRequestNumber: field.nullable(field.number()),
  pullRequestUrl: field.nullable(field.string()),
  publicationError: field.nullable(field.string()),
});

const Workspace = defineClientEntity(AtlasWorkspaceSchema);
const WorkspaceSettings = Workspace.view('AtlasWorkspaceSettings', {
  id: true,
  slug: true,
  name: true,
  visibility: true,
});

const Membership = defineClientEntity(AtlasWorkspaceMembershipSchema);
const WorkspaceMember = Membership.view('AtlasWorkspaceMember', {
  id: true,
  userId: true,
  role: true,
  status: true,
  user: {
    id: true,
    name: true,
    email: true,
    image: true,
  },
});

export const workspaceSettingsQuery = Workspace.all().as(WorkspaceSettings).limit(1);
export const workspaceMembersQuery = Membership.all().as(WorkspaceMember).limit(100);

const Invitation = defineClientEntity(AtlasWorkspaceInvitationSchema);
const WorkspaceInvitation = Invitation.view('AtlasWorkspaceInvitationSettings', {
  id: true,
  recipientKind: true,
  recipientUserId: true,
  recipientProvider: true,
  recipientProviderAccountId: true,
  proposedRole: true,
  status: true,
  expiresAt: true,
  createdAt: true,
});

export const workspaceInvitationsQuery = Invitation.all()
  .as(WorkspaceInvitation)
  .limit(100);

const Source = defineClientEntity(AtlasWorkspaceSourceSchema);
const WorkspaceSource = Source.view('AtlasWorkspaceSourceSettings', {
  id: true,
  sourceId: true,
  provider: true,
  repository: true,
  ref: true,
  status: true,
  contributorAccess: true,
});

export const workspaceSourcesQuery = Source.all().as(WorkspaceSource).limit(100);

const Contributor = defineClientEntity(AtlasWorkspaceContributorSchema);
const WorkspaceContributor = Contributor.view('AtlasWorkspaceContributorSettings', {
  id: true,
  sourceId: true,
  provider: true,
  providerAccountId: true,
  login: true,
  avatarUrl: true,
  kind: true,
  contributionCount: true,
  lastContributedAt: true,
  linkedUserId: true,
});

export const workspaceContributorsQuery = Contributor.all()
  .as(WorkspaceContributor)
  .limit(200);

const SourceImport = defineClientEntity(AtlasWorkspaceSourceImportSchema);
const WorkspaceSourceImport = SourceImport.view('AtlasWorkspaceSourceImportSettings', {
  id: true,
  triggerSourceId: true,
  trigger: true,
  providerDeliveryId: true,
  triggerRevision: true,
  pullRequestNumber: true,
  pullRequestTitle: true,
  pullRequestAuthorAvatarUrl: true,
  repository: true,
  observedRevision: true,
  status: true,
  startedAt: true,
  completedAt: true,
  error: true,
  diagnosticsJson: true,
});

export const workspaceSourceImportsQuery = SourceImport.all()
  .as(WorkspaceSourceImport)
  .orderBy(sourceImport => sourceImport.startedAt.desc())
  .limit(50);

const ProjectionRevision = defineClientEntity(AtlasWorkspaceProjectionRevisionSchema);
const WorkspaceProjectionRevision = ProjectionRevision.view('AtlasWorkspaceProjectionRevisionPulse', {
  id: true,
  startedAt: true,
});

export const workspaceProjectionRevisionQuery = ProjectionRevision.all()
  .as(WorkspaceProjectionRevision)
  .orderBy(revision => revision.startedAt.desc())
  .orderBy(revision => revision.id.desc())
  .limit(1);

const ItemChangeProposal = defineClientEntity(AtlasItemChangeProposalSchema);
const ItemChangeProposalReview = ItemChangeProposal.view('AtlasItemChangeProposalReview', {
  id: true,
  itemId: true,
  instruction: true,
  selection: true,
  anchorType: true,
  anchorKey: true,
  anchorMetadataJson: true,
  summary: true,
  baseContent: true,
  proposedContent: true,
  status: true,
  createdAt: true,
});

export const itemChangeProposalsQuery = (itemId: string) =>
  ItemChangeProposal.all()
    .as(ItemChangeProposalReview)
    .where(proposal => proposal.itemId.eq(itemId))
    .where(proposal => proposal.status.eq('ready'))
    .orderBy(proposal => proposal.createdAt.desc())
    .limit(20);

const OutboundChange = defineClientEntity(AtlasOutboundChangeSchema);
const OutboundChangeSummary = OutboundChange.view('AtlasOutboundChangeSummary', {
  id: true,
  itemId: true,
  sourcePath: true,
  repository: true,
  baseProviderRevision: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  branchName: true,
  commitSha: true,
  pullRequestNumber: true,
  pullRequestUrl: true,
  publicationError: true,
});

export const outboundChangesQuery = (itemId: string) =>
  OutboundChange.all()
    .as(OutboundChangeSummary)
    .where(change => change.itemId.eq(itemId))
    .orderBy(change => change.createdAt.desc())
    .limit(20);
