import { field, graphSchema } from '@ontahi/core';
import { entity, relation } from '@ontahi/core/runtime/server';

const sourceRevisionFields = {
  id: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  repository: field.nullable(field.string()),
  authority: field.enum(['markdown', 'github']),
  revision: field.nonEmptyString({ trim: true }),
  revisionKind: field.enum(['git', 'content-sha256']),
  observedAt: field.nonEmptyString({ trim: true }),
};

const sourceRecordFields = {
  id: field.id(),
  canonicalPath: field.nonEmptyString({ trim: true }),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourcePath: field.nonEmptyString({ trim: true }),
  sourceFilePath: field.nullable(field.string()),
  recordKind: field.enum(['item', 'plan', 'other']),
  content: field.string(),
  contentHash: field.nonEmptyString({ trim: true }),
};

const sourceChangeSetFields = {
  id: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  baseSourceRevisionId: field.id(),
  targetSourceRevisionId: field.id(),
  operationCount: field.number(),
  operationsJson: field.string(),
  provenanceJson: field.string(),
  provider: field.enum(['github']),
  providerDeliveryId: field.nullable(field.string()),
  unitOfWorkId: field.nullable(field.string()),
  sessionId: field.nullable(field.string()),
  principalId: field.nullable(field.string()),
  observedAt: field.nonEmptyString({ trim: true }),
};

export const AtlasSourceRevision = entity({
  name: 'AtlasSourceRevision',
  fields: sourceRevisionFields,
});

export const AtlasSourceRecord = entity({
  name: 'AtlasSourceRecord',
  fields: sourceRecordFields,
  relations: {
    revision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
  },
});

export const AtlasSourceChangeSet = entity({
  name: 'AtlasSourceChangeSet',
  fields: sourceChangeSetFields,
  relations: {
    baseRevision: relation.belongsTo(AtlasSourceRevision, { via: 'baseSourceRevisionId' }),
    targetRevision: relation.belongsTo(AtlasSourceRevision, { via: 'targetSourceRevisionId' }),
  },
});
