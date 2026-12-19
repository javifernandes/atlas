import { field, graphSchema, type GraphSchemaValue } from '@ontahi/core';

import { AtlasWorkspaceReferenceSchema } from './workspace-administration';

export const AtlasWorkspaceStartPlanAgentInputSchema = graphSchema.object({
  workspace: graphSchema.ref(AtlasWorkspaceReferenceSchema),
  planId: field.id(),
  task: field.nonEmptyString({ trim: true }),
});

export const AtlasWorkspaceStartPlanAgentOutputSchema = graphSchema.object({
  provider: field.nonEmptyString({ trim: true }),
  providerSessionId: field.nonEmptyString({ trim: true }),
  providerTurnId: field.nullable(field.nonEmptyString({ trim: true })),
  status: field.enum(['action-required', 'cancelled', 'completed', 'failed']),
  output: field.string(),
});

export type AtlasWorkspaceStartPlanAgentInput = GraphSchemaValue<
  typeof AtlasWorkspaceStartPlanAgentInputSchema
>;
