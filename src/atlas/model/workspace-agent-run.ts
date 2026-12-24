import { createEntityRef, entity, field, graphSchema, type GraphSchemaValue } from '@ontahi/core';

import { AtlasWorkspaceReferenceSchema } from './workspace-administration';

const ProposalReference = entity('AtlasItemChangeProposal', { id: field.id() });
export const atlasItemChangeProposalRef = (id: string) => createEntityRef(ProposalReference, { id });

export const RequestProposalRevisionInput = graphSchema.object({
  proposal: graphSchema.ref(ProposalReference),
  expectedRevisionId: field.id(),
  feedback: field.nonEmptyString({ trim: true }),
  publishedChangeId: graphSchema.optional(field.id()),
});

export const RequestProposalRevisionOutput = graphSchema.object({
  proposalId: field.id(),
  revisionId: field.id(),
});

export const requestProposalRevisionTaskId = 'atlas.item-change-proposal.request-revision';

export const AtlasWorkspaceProposeItemChangeInputSchema = graphSchema.object({
  workspace: graphSchema.ref(AtlasWorkspaceReferenceSchema),
  itemId: field.id(),
  instruction: field.nonEmptyString({ trim: true }),
  selection: field.nullable(field.string()),
  anchorType: field.nullable(field.enum(['item', 'block', 'text_range'])),
  anchorKey: field.nullable(field.string()),
  anchorMetadataJson: field.nullable(field.string()),
});

export const AtlasWorkspaceProposeItemChangeOutputSchema = graphSchema.object({
  proposalId: field.nullable(field.id()),
  provider: field.nonEmptyString({ trim: true }),
  providerSessionId: field.nonEmptyString({ trim: true }),
  providerTurnId: field.nullable(field.nonEmptyString({ trim: true })),
  status: field.enum(['action-required', 'cancelled', 'completed', 'failed']),
  baseContent: field.string(),
  summary: field.string(),
  proposedContent: field.string(),
});

export const AtlasWorkspaceDiscardItemChangeProposalInputSchema = graphSchema.object({
  workspace: graphSchema.ref(AtlasWorkspaceReferenceSchema),
  proposalId: field.id(),
  expectedRevisionId: graphSchema.optional(field.id()),
});

export const AtlasWorkspaceDiscardItemChangeProposalOutputSchema = graphSchema.object({
  proposalId: field.id(),
  status: field.enum(['discarded']),
});

export const AtlasWorkspaceAcceptItemChangeProposalInputSchema = graphSchema.object({
  workspace: graphSchema.ref(AtlasWorkspaceReferenceSchema),
  proposalId: field.id(),
  expectedRevisionId: graphSchema.optional(field.id()),
});

export const AtlasWorkspaceAcceptItemChangeProposalOutputSchema = graphSchema.object({
  proposalId: field.id(),
  outboundChangeId: field.id(),
  status: field.enum(['pending-publication']),
});

export const AtlasWorkspacePublishOutboundChangeInputSchema = graphSchema.object({
  workspace: graphSchema.ref(AtlasWorkspaceReferenceSchema),
  outboundChangeId: field.id(),
});

export const AtlasWorkspacePublishOutboundChangeOutputSchema = graphSchema.object({
  outboundChangeId: field.id(),
  deliveryId: field.id(),
  status: field.enum(['published']),
  branchName: field.nonEmptyString({ trim: true }),
  commitSha: field.nonEmptyString({ trim: true }),
  pullRequestNumber: field.number(),
  pullRequestUrl: field.nonEmptyString({ trim: true }),
});

export type AtlasWorkspaceProposeItemChangeInput = GraphSchemaValue<
  typeof AtlasWorkspaceProposeItemChangeInputSchema
>;
