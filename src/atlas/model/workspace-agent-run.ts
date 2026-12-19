import { field, graphSchema, type GraphSchemaValue } from '@ontahi/core';

import { AtlasWorkspaceReferenceSchema } from './workspace-administration';

export const AtlasWorkspaceProposeItemChangeInputSchema = graphSchema.object({
  workspace: graphSchema.ref(AtlasWorkspaceReferenceSchema),
  itemId: field.id(),
  instruction: field.nonEmptyString({ trim: true }),
  selection: field.nullable(field.string()),
});

export const AtlasWorkspaceProposeItemChangeOutputSchema = graphSchema.object({
  provider: field.nonEmptyString({ trim: true }),
  providerSessionId: field.nonEmptyString({ trim: true }),
  providerTurnId: field.nullable(field.nonEmptyString({ trim: true })),
  status: field.enum(['action-required', 'cancelled', 'completed', 'failed']),
  baseContent: field.string(),
  summary: field.string(),
  proposedContent: field.string(),
});

export type AtlasWorkspaceProposeItemChangeInput = GraphSchemaValue<
  typeof AtlasWorkspaceProposeItemChangeInputSchema
>;
