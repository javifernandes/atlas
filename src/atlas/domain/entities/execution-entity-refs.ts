import { field } from '@ontahi/core';
import { entity } from '@ontahi/core/runtime/server';

export const atlasExecutionStreamRootFields = {
  id: field.id(),
  streamId: field.id(),
  planId: field.id(),
  addedAt: field.nonEmptyString({ trim: true }),
};

export const atlasExecutionStreamActivityFields = {
  id: field.id(),
  streamId: field.id(),
  pullRequestId: field.id(),
  planId: field.nullable(field.id()),
  kind: field.enum(['pull-request-merged']),
  attribution: field.enum(['implicit-single-open', 'explicit-directive']),
  occurredAt: field.nonEmptyString({ trim: true }),
  createdAt: field.nonEmptyString({ trim: true }),
};

export const AtlasExecutionStreamActivityRef = entity.ref('AtlasExecutionStreamActivity', {
  fields: atlasExecutionStreamActivityFields,
});
export const AtlasExecutionStreamRootRef = entity.ref('AtlasExecutionStreamRoot', {
  fields: atlasExecutionStreamRootFields,
});
